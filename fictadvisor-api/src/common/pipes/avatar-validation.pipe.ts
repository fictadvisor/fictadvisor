import { Injectable, PipeTransform } from '@nestjs/common';
import { extname } from 'path';
import { TooLargeSizeException } from '../exceptions/too-large-size.exception';
import { DataNotFoundException } from '../exceptions/data-not-found.exception';
import { InvalidExtensionException } from '../exceptions/invalid-extension.exception';

export const AVATAR_MAX_SIZE = 1048576;

// For FileInterceptor('avatar'). Without a limit multer buffers the whole upload in memory
// before this pipe ever sees its size; with it, multer stops reading just past
// AVATAR_MAX_SIZE and Nest answers 413, the same status as the check below. One byte of
// headroom because busboy already trips on a file exactly at its limit.
export const AVATAR_UPLOAD_OPTIONS = { limits: { fileSize: AVATAR_MAX_SIZE + 1, files: 1 } };
const AVATAR_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

@Injectable()
export class AvatarValidationPipe implements PipeTransform {
  transform (file: Express.Multer.File) {

    if (!file) throw new DataNotFoundException();

    const ext = extname(file.originalname);

    if (!AVATAR_EXTENSIONS.includes(ext)) {
      throw new InvalidExtensionException();
    }

    if (file.size > AVATAR_MAX_SIZE) {
      throw new TooLargeSizeException('1 MB');
    }

    return file;
  }
}
