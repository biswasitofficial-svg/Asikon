const MiB = 1024 * 1024;
export const MAX_FILE_BYTES = 40 * MiB;
const MAX_TOTAL_BYTES = 160 * MiB;
const filesName = "files";
const req = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
export function offlineFileType(name, mime) {
  const ext = String(name || "").toLowerCase().match(/\.(pdf|mp4|webm)$/)?.[1];
  const expected = {pdf:"application/pdf", mp4:"video/mp4", webm:"video/webm"}[ext];
  return expected && (!mime || mime === "application/octet-stream" || mime === expected) ? expected : "";
}
async function database(storage, owner) {
  if (!owner || !storage?.open) throw new Error("On-device storage is unavailable.");
  const open = storage.open("asikon-downloads:" + owner, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(filesName, { keyPath: "id" });
  return req(open);
}
async function operation(storage, owner, mode, run) {
  const db = await database(storage, owner);
  try {
    const tx = db.transaction(filesName, mode);
    const complete = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error("On-device storage could not be updated."));
    });
    const result = await Promise.all([run(tx.objectStore(filesName)),complete]);
    return result[0];
  } finally { db.close(); }
}
function metadata(store) {
  return new Promise((resolve, reject) => {
    const files = [];
    const cursor = store.openCursor();
    cursor.onerror = () => reject(cursor.error);
    cursor.onsuccess = () => {
      const item = cursor.result;
      if (!item) { resolve(files); return; }
      const {id,name,type,size,added} = item.value;
      files.push({id,name,type,size,added});
      item.continue();
    };
  });
}
export const listOfflineFiles = (storage, owner) => operation(storage, owner, "readonly", metadata);
export const getOfflineFile = (storage, owner, id) => operation(storage, owner, "readonly", store => req(store.get(id)));
export const removeOfflineFile = (storage, owner, id) => operation(storage, owner, "readwrite", store => req(store.delete(id)));
export async function saveOfflineFile(storage, owner, file, id) {
  const type = offlineFileType(file?.name, file?.type);
  if (!type) throw new Error("Choose a PDF, MP4 or WebM file.");
  if (!file.size || file.size > MAX_FILE_BYTES) throw new Error("Choose a file up to 40 MB.");
  const header = new Uint8Array(await file.slice(0,12).arrayBuffer());
  const matchesContainer = type === "application/pdf" ? String.fromCharCode(...header.slice(0,5)) === "%PDF-"
    : type === "video/mp4" ? String.fromCharCode(...header.slice(4,8)) === "ftyp"
    : header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3;
  if (!matchesContainer) throw new Error("That file does not look like a valid PDF or video.");
  const {name,size} = file;
  const blob = file.slice(0,size,type);
  await operation(storage, owner, "readwrite", async store => {
    const existing = await metadata(store);
    if (existing.reduce((sum, f) => sum + f.size, 0) + size > MAX_TOTAL_BYTES) throw new Error("Your Asikon downloads are full. Remove a file and try again.");
    return req(store.put({id,name,type,size,blob,added:Date.now()}));
  });
}
