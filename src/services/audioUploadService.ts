import { supabaseService, generateUUID } from './supabaseService';
import {
  AudioUploadScope,
  LEARNING_AUDIO_BUCKET,
  sanitizeAudioFilename,
  validateMp3File
} from '../utils/audioMedia';

export interface UploadedAudioResult {
  url: string;
  path: string;
  filename: string;
  size: number;
}

function formatAudioUploadError(message: string): string {
  if (/bucket.*not found|not found.*bucket/i.test(message)) {
    return 'Le dossier de stockage audio Supabase (learning-audio) n’est pas encore créé. Exécutez la migration supabase/migrations/20261222090000_audio_listening_support.sql dans l’éditeur SQL de Supabase.';
  }
  if (/row-level security|permission|unauthorized|forbidden|403/i.test(message)) {
    return 'Vous n’avez pas l’autorisation de téléverser ce fichier audio. Vérifiez que vous êtes connecté en tant qu’enseignant et que la migration audio a bien été exécutée.';
  }
  if (/mime|invalid.*type|unsupported/i.test(message)) {
    return 'Format audio refusé par le serveur. Utilisez un fichier MP3 valide (audio/mpeg).';
  }
  if (/payload too large|entity too large|size/i.test(message)) {
    return 'Fichier MP3 trop volumineux (maximum 20 Mo).';
  }
  return `Téléversement audio impossible : ${message}`;
}

export async function uploadMp3Audio(file: File, scope: AudioUploadScope): Promise<UploadedAudioResult> {
  const validation = validateMp3File(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Fichier MP3 invalide.');
  }

  const client = supabaseService.getClient();
  if (!client) {
    throw new Error('Supabase n’est pas configuré : impossible de téléverser un fichier MP3.');
  }

  const safeFilename = sanitizeAudioFilename(file.name);
  const storagePath = `${scope}/${generateUUID()}.mp3`;

  const { error: uploadError } = await client.storage
    .from(LEARNING_AUDIO_BUCKET)
    .upload(storagePath, file, {
      contentType: 'audio/mpeg',
      upsert: false,
      cacheControl: '31536000'
    });

  if (uploadError) {
    throw new Error(formatAudioUploadError(uploadError.message));
  }

  const { data } = client.storage.from(LEARNING_AUDIO_BUCKET).getPublicUrl(storagePath);
  if (!data?.publicUrl) {
    throw new Error('Le fichier MP3 a été envoyé, mais son URL publique est introuvable.');
  }

  return {
    url: data.publicUrl,
    path: storagePath,
    filename: safeFilename,
    size: file.size
  };
}

export function extractStoragePathFromAudioUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const marker = `/storage/v1/object/public/${LEARNING_AUDIO_BUCKET}/`;
    const index = parsed.pathname.indexOf(marker);
    if (index === -1) return null;
    const rawPath = parsed.pathname.slice(index + marker.length);
    const decoded = decodeURIComponent(rawPath);
    if (!decoded || decoded.includes('..')) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function deleteUploadedAudioBestEffort(url?: string | null): Promise<void> {
  if (!url) return;
  const path = extractStoragePathFromAudioUrl(url);
  if (!path) return;
  const client = supabaseService.getClient();
  if (!client) return;
  try {
    await client.storage.from(LEARNING_AUDIO_BUCKET).remove([path]);
  } catch {
    // Non-blocking cleanup: a track may still be referenced by a historical snapshot.
  }
}
