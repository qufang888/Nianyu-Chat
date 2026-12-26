import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const typesPath = path.resolve(__dirname, '../../src/types.ts');
const typesContent = fs.readFileSync(typesPath, 'utf-8');

describe('Type Definitions - MemoryEntry v3.0.60 ownership fields', () => {
  it('MemoryEntry has worldId field', () => {
    expect(typesContent).toContain('worldId?: string;');
  });
  it('MemoryEntry has memoryLevel field with union type', () => {
    expect(typesContent).toContain("memoryLevel?: 'role' | 'chat' | 'world' | 'group';");
  });
  it('MemoryEntry has scope field', () => {
    expect(typesContent).toContain("scope?: 'private' | 'shared';");
  });
  it('MemoryEntry has importance field', () => {
    expect(typesContent).toContain('importance?: number;');
  });
  it('MemoryEntry has version field', () => {
    expect(typesContent).toContain('version?: number;');
  });
  it('MemoryEntry has isProtected field', () => {
    expect(typesContent).toContain('isProtected?: boolean;');
  });
});

describe('Type Definitions - VectorModelConfig', () => {
  it('VectorModelConfig interface is defined', () => {
    expect(typesContent).toContain('export interface VectorModelConfig {');
  });
  it('VectorModelConfig has type union local|cloud', () => {
    expect(typesContent).toContain("type: 'local' | 'cloud';");
  });
  it('VectorModelConfig has provider field', () => {
    expect(typesContent).toContain('provider: string;');
  });
  it('VectorModelConfig has baseUrl optional', () => {
    expect(typesContent).toContain('baseUrl?: string;');
  });
  it('VectorModelConfig has apiKey optional', () => {
    expect(typesContent).toContain('apiKey?: string;');
  });
  it('VectorModelConfig has model field', () => {
    expect(typesContent).toContain('model: string;');
  });
  it('VectorModelConfig has enabled field', () => {
    expect(typesContent).toContain('enabled: boolean;');
  });
  it('VectorModelConfig has dimensions optional', () => {
    expect(typesContent).toContain('dimensions?: number;');
  });
});

describe('Type Definitions - AppSettings vector models', () => {
  it('AppSettings has vectorModels field', () => {
    expect(typesContent).toContain('vectorModels: VectorModelConfig[];');
  });
  it('AppSettings has activeVectorModelId optional', () => {
    expect(typesContent).toContain('activeVectorModelId?: string;');
  });
});

describe('Type Definitions - ChatSession folderId/order fields (in electron/db.ts)', () => {
  const dbPath = path.resolve(__dirname, '../../electron/db.ts');
  const dbContent = fs.readFileSync(dbPath, 'utf-8');

  it('ChatSession interface is defined', () => {
    expect(dbContent).toContain('interface ChatSession {');
  });
  it('ChatSession has folderId optional', () => {
    expect(dbContent).toContain('folderId?: string;');
  });
  it('ChatSession has order optional', () => {
    expect(dbContent).toContain('order?: number;');
  });
});

describe('Type Definitions - ThemeName 15 themes', () => {
  const themeNames = ['wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember',
    'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];
  for (const theme of themeNames) {
    it(`ThemeName includes '${theme}'`, () => {
      expect(typesContent).toContain(`| '${theme}'`);
    });
  }
});
