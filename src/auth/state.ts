import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const STATE_EXPIRY = '10m';

export interface StateData {
  slackUserId: string;
  slackTeamId: string;
}

export function createSignedState(data: StateData): string {
  return jwt.sign(data, config.encryptionKey, { expiresIn: STATE_EXPIRY });
}

export function verifyState(state: string): StateData {
  try {
    const decoded = jwt.verify(state, config.encryptionKey) as StateData;
    return decoded;
  } catch (error) {
    throw new Error('Invalid or expired OAuth state');
  }
}
