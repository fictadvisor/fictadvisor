import { Controller, INestApplication, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AVATAR_MAX_SIZE, AVATAR_UPLOAD_OPTIONS, AvatarValidationPipe } from '../../src/common/pipes/avatar-validation.pipe';

// The avatar endpoint used FileInterceptor('avatar') with no limits, so multer read an
// upload of any size into memory before AvatarValidationPipe rejected it.
@Controller()
class UploadController {
  @Post('avatar')
  @UseInterceptors(FileInterceptor('avatar', AVATAR_UPLOAD_OPTIONS))
  upload (@UploadedFile(AvatarValidationPipe) file: Express.Multer.File) {
    return { size: file.size };
  }
}

describe('avatar upload limit', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [UploadController] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterAll(() => app.close());

  it('accepts an avatar up to the limit', async () => {
    const res = await request(app.getHttpServer())
      .post('/avatar')
      .attach('avatar', Buffer.alloc(AVATAR_MAX_SIZE), 'a.png')
      .expect(201);
    expect(res.body.size).toBe(AVATAR_MAX_SIZE);
  });

  it('rejects an avatar one byte over the limit with 413', async () => {
    await request(app.getHttpServer())
      .post('/avatar')
      .attach('avatar', Buffer.alloc(AVATAR_MAX_SIZE + 1), 'a.png')
      .expect(413);
  });

  it('stops reading a huge avatar instead of buffering it', async () => {
    const res = await request(app.getHttpServer())
      .post('/avatar')
      .attach('avatar', Buffer.alloc(8 * AVATAR_MAX_SIZE), 'a.png')
      .expect(413);
    // Multer's own error, not the pipe's: the file never reached the handler's pipe.
    expect(res.body.message).toBe('File too large');
  });
});
