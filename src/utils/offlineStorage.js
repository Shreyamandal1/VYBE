const DB_NAME = 'VYBE_Offline_Music';
const DB_VERSION = 1;
const STORE_NAME = 'offline_tracks';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveOfflineTrack(track) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).add(track);

    transaction.oncomplete = () => {
      db.close();
      resolve(true);
    };

    const fail = () => {
      db.close();
      reject(transaction.error || new Error('Could not save offline track'));
    };
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
}

export async function getOfflineTracks() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME)
      .objectStore(STORE_NAME).getAll();

    request.onsuccess = () => {
      db.close();
      resolve(request.result || []);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}

export async function removeOfflineTrack(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(id);

    transaction.oncomplete = () => {
      db.close();
      resolve(true);
    };

    const fail = () => {
      db.close();
      reject(transaction.error || new Error('Could not remove offline track'));
    };
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
}
