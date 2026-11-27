import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { firebaseServices } from './firebase';
import { cloudRepository } from './cloud-repository.mjs';

function reference(user) {
  const { auth, db } = firebaseServices();
  if (!user?.uid || auth.currentUser?.uid !== user.uid) throw new Error('Entre novamente para acessar seus registros.');
  return { db, ref: doc(db, 'users', user.uid, 'finance', 'state') };
}
const repository = cloudRepository({
  async read(user) {
    const { ref } = reference(user);
    const snapshot = await getDocFromServer(ref);
    return snapshot.exists() ? snapshot.data() : null;
  },
  async transact(user, action) {
    const { ref, db } = reference(user);
    return runTransaction(db, transaction => action({
      async read() { const snapshot = await transaction.get(ref); return snapshot.exists() ? snapshot.data() : null; },
      write(record) { transaction.set(ref, record); },
    }));
  },
  timestamp: serverTimestamp,
});
export const readCloud = repository.load;
export const writeCloud = repository.save;
