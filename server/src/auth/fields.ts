import { AVATARS } from '@krikbuzz/shared';
import { z } from 'zod';

// The same rules at signup and when an admin edits a fan.
export const nameSchema = z.string().trim().min(1, 'Enter your name').max(50, 'Use at most 50 characters');
export const avatarSchema = z.enum(AVATARS, 'Choose one of the pictures');
