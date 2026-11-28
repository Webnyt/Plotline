// Verifies Firebase Auth ID tokens (Google sign-in) without firebase-admin.
// Follows Firebase's documented rules for third-party verification:
// https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

export interface FirebaseIdToken {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  auth_time: number;
  iat: number;
  exp: number;
  firebase?: { sign_in_provider?: string; [key: string]: unknown };
  [claim: string]: unknown;
}

const PROJECT_ID: string = firebaseConfig.projectId;

// Google's public signing keys for Firebase ID tokens. jose caches them and
// refetches when a token arrives with an unknown key id.
const GOOGLE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
);
let remoteKeys: JWTVerifyGetKey | undefined;
const googleKeys = (): JWTVerifyGetKey => (remoteKeys ??= createRemoteJWKSet(GOOGLE_JWKS_URL));

export async function verifyFirebaseIdToken(
  token: string,
  options: { keys?: JWTVerifyGetKey; projectId?: string } = {}
): Promise<FirebaseIdToken> {
  const projectId = options.projectId ?? PROJECT_ID;
  const { payload } = await jwtVerify(token, options.keys ?? googleKeys(), {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
    requiredClaims: ['sub', 'iat', 'exp', 'auth_time'],
    clockTolerance: 5,
  });

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Invalid token subject');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > now + 5) {
    throw new Error('Invalid token auth_time');
  }

  return { ...payload, uid: payload.sub } as FirebaseIdToken;
}
