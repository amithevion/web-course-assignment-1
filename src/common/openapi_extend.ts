import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

// Import this module before building any zod schema.
extendZodWithOpenApi(z);
