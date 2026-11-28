import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function syncUserProfileToFirestore(params: {
  uid: string;
  email: string;
  displayName: string;
  bio: string;
  moviesPct: number;
  booksPct: number;
  podcastsPct: number;
  totalInteractions: number;
}) {
  const safeDisplayName = (params.displayName || 'Plotline Explorer').slice(0, 80);
  const safeBio = (params.bio || '').slice(0, 300);
  const publicPath = `users/${params.uid}`;
  const privatePath = `users/${params.uid}/private/profile`;

  try {
    await setDoc(
      doc(db, 'users', params.uid),
      {
        uid: params.uid,
        displayName: safeDisplayName,
        bio: safeBio,
        moviesPct: Math.min(100, Math.max(0, Math.round(params.moviesPct))),
        booksPct: Math.min(100, Math.max(0, Math.round(params.booksPct))),
        podcastsPct: Math.min(100, Math.max(0, Math.round(params.podcastsPct))),
        totalInteractions: Math.min(5000, Math.max(0, Math.round(params.totalInteractions))),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  try {
    await setDoc(
      doc(db, 'users', params.uid, 'private', 'profile'),
      {
        uid: params.uid,
        email: (params.email && params.email.length >= 3 ? params.email : `${params.uid}@plotline.local`).slice(0, 254),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function syncUserEdgeToFirestore(params: {
  uid: string;
  itemId: string;
  status: string;
  isLiked: boolean;
  rating: number | null;
  review?: string;
}) {
  const path = `users/${params.uid}/graphEdges/${params.itemId}`;
  try {
    const payload: Record<string, unknown> = {
      uid: params.uid,
      itemId: params.itemId.slice(0, 128),
      status: params.status,
      isLiked: Boolean(params.isLiked),
      rating: params.rating === null ? null : Math.min(5, Math.max(1, Math.round(params.rating))),
      updatedAt: serverTimestamp(),
    };
    if (params.review !== undefined) {
      payload.review = params.review ? params.review.slice(0, 500) : null;
    }

    await setDoc(doc(db, 'users', params.uid, 'graphEdges', params.itemId), payload, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCustomListToFirestore(params: {
  uid: string;
  listId: string;
  name: string;
  description: string;
  itemIds: string[];
}) {
  const path = `users/${params.uid}/customLists/${params.listId}`;
  try {
    await setDoc(
      doc(db, 'users', params.uid, 'customLists', params.listId),
      {
        uid: params.uid,
        name: params.name.slice(0, 80),
        description: params.description.slice(0, 240),
        itemIds: params.itemIds.slice(0, 50),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
