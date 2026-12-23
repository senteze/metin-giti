import type { App } from 'obsidian';
import { TFile, normalizePath } from 'obsidian';

export interface FaultRule {
	/** Substring or regex matched against normalized path on adapter.write(). */
	pathMatch: string | RegExp;
	/** Optional error message. */
	message?: string;
	/** If true, fault triggers once and is automatically cleared. */
	once?: boolean;
}

export interface MemoryVaultHarness {
	app: App;
	files: Map<string, string>;
	dirs: Set<string>;
	vaultFiles: Map<string, TFile>;
	setNote: (path: string, content: string) => TFile;
	deleteNote: (path: string) => void;
	setWriteFault: (rule: FaultRule | null) => void;
}

export function createTestFile(path: string): TFile {
	const file = new TFile();
	const norm = normalizePath(path);
	const name = norm.split('/').pop() ?? norm;
	const dotIdx = name.lastIndexOf('.');
	file.path = norm;
	file.name = name;
	file.basename = dotIdx >= 0 ? name.slice(0, dotIdx) : name;
	file.extension = dotIdx >= 0 ? name.slice(dotIdx + 1) : '';
	return file;
}

export function createMemoryVault(): MemoryVaultHarness {
	const files = new Map<string, string>();
	const dirs = new Set<string>();
	const vaultFiles = new Map<string, TFile>();
	let writeFault: FaultRule | null = null;

	const shouldFailWrite = (normPath: string): string | null => {
		if (!writeFault) {
			return null;
		}
		const matched =
			typeof writeFault.pathMatch === 'string'
				? normPath.includes(writeFault.pathMatch)
				: writeFault.pathMatch.test(normPath);
		if (!matched) {
			return null;
		}
		const msg = writeFault.message ?? `Injected write failure: ${normPath}`;
		if (writeFault.once !== false) {
			writeFault = null;
		}
		return msg;
	};

	const adapter = {
		exists: (p: string): Promise<boolean> => {
			const norm = normalizePath(p);
			return Promise.resolve(files.has(norm) || dirs.has(norm));
		},
		mkdir: (p: string): Promise<void> => {
			const norm = normalizePath(p);
			const parts = norm.split('/');
			let acc = '';
			for (const part of parts) {
				acc = acc ? `${acc}/${part}` : part;
				dirs.add(acc);
			}
			return Promise.resolve();
		},
		read: (p: string): Promise<string> => {
			const norm = normalizePath(p);
			const val = files.get(norm);
			if (val === undefined) {
				return Promise.reject(new Error(`ENOENT: ${norm}`));
			}
			return Promise.resolve(val);
		},
		write: (p: string, data: string): Promise<void> => {
			const norm = normalizePath(p);
			const errMsg = shouldFailWrite(norm);
			if (errMsg !== null) {
				return Promise.reject(new Error(errMsg));
			}
			const slashIdx = norm.lastIndexOf('/');
			if (slashIdx > 0) {
				const dir = norm.slice(0, slashIdx);
				const parts = dir.split('/');
				let acc = '';
				for (const part of parts) {
					acc = acc ? `${acc}/${part}` : part;
					dirs.add(acc);
				}
			}
			files.set(norm, data);
			return Promise.resolve();
		},
		remove: (p: string): Promise<void> => {
			const norm = normalizePath(p);
			files.delete(norm);
			return Promise.resolve();
		},
		rmdir: (p: string, recursive: boolean): Promise<void> => {
			const norm = normalizePath(p);
			dirs.delete(norm);
			if (recursive) {
				const prefix = `${norm}/`;
				for (const key of Array.from(files.keys())) {
					if (key.startsWith(prefix)) {
						files.delete(key);
					}
				}
				for (const key of Array.from(dirs)) {
					if (key.startsWith(prefix)) {
						dirs.delete(key);
					}
				}
			}
			return Promise.resolve();
		},
		list: (
			p: string,
		): Promise<{ files: string[]; folders: string[] }> => {
			const norm = normalizePath(p);
			const prefix = norm === '/' || norm === '' ? '' : `${norm}/`;
			const childFiles: string[] = [];
			const childFolders = new Set<string>();

			for (const key of files.keys()) {
				if (!key.startsWith(prefix)) {
					continue;
				}
				const rest = key.slice(prefix.length);
				if (!rest.includes('/')) {
					childFiles.push(key);
				} else {
					const firstSeg = rest.split('/')[0];
					if (firstSeg) {
						childFolders.add(`${prefix}${firstSeg}`);
					}
				}
			}
			for (const dir of dirs) {
				if (!dir.startsWith(prefix) || dir === norm) {
					continue;
				}
				const rest = dir.slice(prefix.length);
				if (!rest.includes('/')) {
					childFolders.add(dir);
				}
			}
			return Promise.resolve({
				files: childFiles,
				folders: Array.from(childFolders),
			});
		},
		stat: (p: string): Promise<{ size: number } | null> => {
			const norm = normalizePath(p);
			const data = files.get(norm);
			if (data === undefined) {
				return Promise.resolve(null);
			}
			return Promise.resolve({ size: Buffer.byteLength(data, 'utf8') });
		},
	};

	const vault = {
		adapter,
		read: (file: TFile): Promise<string> => {
			const data = files.get(normalizePath(file.path));
			if (data === undefined) {
				return Promise.reject(new Error(`Missing note: ${file.path}`));
			}
			return Promise.resolve(data);
		},
		modify: (file: TFile, data: string): Promise<void> => {
			const norm = normalizePath(file.path);
			files.set(norm, data);
			if (!vaultFiles.has(norm)) {
				vaultFiles.set(norm, file);
			}
			return Promise.resolve();
		},
		getAbstractFileByPath: (p: string): TFile | null => {
			return vaultFiles.get(normalizePath(p)) ?? null;
		},
	};

	const app = { vault } as unknown as App;

	const setNote = (path: string, content: string): TFile => {
		const norm = normalizePath(path);
		const file = createTestFile(norm);
		vaultFiles.set(norm, file);
		files.set(norm, content);
		return file;
	};

	const deleteNote = (path: string): void => {
		const norm = normalizePath(path);
		vaultFiles.delete(norm);
		files.delete(norm);
	};

	const setWriteFault = (rule: FaultRule | null): void => {
		writeFault = rule;
	};

	return {
		app,
		files,
		dirs,
		vaultFiles,
		setNote,
		deleteNote,
		setWriteFault,
	};
}
