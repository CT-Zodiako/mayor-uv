import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';

@Injectable()
export class FirebaseService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseService.name);
  private db: admin.firestore.Firestore | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.config.get<string>('FIREBASE_CLIENT_EMAIL');
    const privateKey = this.resolvePrivateKey();

    if (!projectId || !clientEmail || !privateKey) {
      this.logger.warn('Firebase Admin is not configured. Backend repositories will use in-memory fallback storage.');
      return;
    }

    try {
      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
        });
      }

      this.db = admin.firestore();
      this.db.settings({ ignoreUndefinedProperties: true });
      this.logger.log(`Firebase Admin initialized for project ${projectId}`);
    } catch (error) {
      this.db = null;
      this.logger.error(`Firebase Admin initialization failed. Using in-memory fallback. ${this.formatError(error)}`);
    }
  }

  get firestore(): admin.firestore.Firestore | null {
    return this.db;
  }

  get isConfigured(): boolean {
    return this.db !== null;
  }

  private resolvePrivateKey(): string | undefined {
    const rawKey = this.config.get<string>('FIREBASE_PRIVATE_KEY');
    if (rawKey) {
      return rawKey.replace(/\\n/g, '\n');
    }

    const base64Key = this.config.get<string>('FIREBASE_PRIVATE_KEY_BASE64');
    if (base64Key) {
      return Buffer.from(base64Key, 'base64').toString('utf8');
    }

    return undefined;
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
