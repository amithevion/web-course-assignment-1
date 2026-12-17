import request from 'supertest';
import { createApp } from '../../app';

/** supertest bound to a fresh `createApp()`. */
export function api() {
  return request(createApp());
}
