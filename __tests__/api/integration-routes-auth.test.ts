/** @jest-environment node */
jest.mock('@/lib/auth-guard', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/services/todoist', () => ({ getTodoistProjects: jest.fn() }));
jest.mock('@/lib/services/notion', () => ({ getNotionDatabases: jest.fn() }));

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth-guard';
import { getTodoistProjects } from '@/lib/services/todoist';
import { getNotionDatabases } from '@/lib/services/notion';
import { GET as projectsGET } from '@/app/api/todoist/projects/route';
import { GET as databasesGET } from '@/app/api/notion/databases/route';

describe.each([
  ['todoist/projects', projectsGET, getTodoistProjects],
  ['notion/databases', databasesGET, getNotionDatabases],
])('GET /api/%s', (path, handler, service) => {
  it('does not list anything for signed-out visitors', async () => {
    (requireAuth as jest.Mock).mockResolvedValue(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );
    const res = await handler(new NextRequest(`http://localhost/api/${path}`));
    expect(res.status).toBe(401);
    expect(service).not.toHaveBeenCalled();
  });
});
