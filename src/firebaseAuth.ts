import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { app, registerFirebaseAuthInstance } from './firebase';

export const auth = getAuth(app);
registerFirebaseAuthInstance(auth);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
