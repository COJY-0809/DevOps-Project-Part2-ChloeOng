const request = require('supertest');
const fs = require('fs').promises;
const path = require('path');
const { app, server } = require('../index');

const TASKS_FILE = path.join('utils', 'tasks.json');

// Known test data written to tasks.json before every test
const testTasks = [
    { id: '1762750000000001', title: 'Complete DevOps Assignment', description: 'Set up Docker & CI/CD pipeline', category: 'School', priority: 'High', status: 'In Progress', deadline: '2026-11-10' },
    { id: '1762750000000003', title: 'Test Backend APIs', description: 'Verify CRUD endpoints & status codes', category: 'Development', priority: 'High', status: 'Completed', deadline: '2026-11-12' },
    { id: '1762750000000004', title: 'Dockerize Node.js App', description: 'Create multi-stage Dockerfile', category: 'Development', priority: 'Medium', status: 'In Progress', deadline: '2026-11-18' },
    { id: '1762750000000005', title: 'Setup GitHub Actions Workflow', description: 'Automated test suite and lint checks', category: 'Development', priority: 'Low', status: 'Pending', deadline: '2026-11-20' },
    { id: '1762750000000006', title: 'Create Pull Request', description: 'Open a PR for the view-task branch', category: 'Development', priority: 'High', status: 'Completed', deadline: '2026-11-09' },
    { id: '1762750000000007', title: 'Buy Groceries', description: 'Milk, eggs, bread and fruit', category: 'Personal', priority: 'Low', status: 'Pending', deadline: '2026-11-12' }
];

let originalData = null;   // the real tasks.json, restored after all tests

beforeAll(async () => {
    try {
        originalData = await fs.readFile(TASKS_FILE, 'utf8');
    } catch (err) {
        originalData = null;
    }
});

beforeEach(async () => {
    await fs.writeFile(TASKS_FILE, JSON.stringify(testTasks, null, 2), 'utf8');
});

afterAll(async () => {
    // put the real tasks.json back, then close the server
    if (originalData === null) {
        await fs.rm(TASKS_FILE, { force: true });
    } else {
        await fs.writeFile(TASKS_FILE, originalData, 'utf8');
    }
    server.close();
});

describe('View Task API', () => {

    describe('GET view tasks', () => {
        it('should return the first page of tasks sorted by deadline', async () => {
            const res = await request(app).get('/view-tasks');

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual([
                '1762750000000006', '1762750000000001', '1762750000000003', '1762750000000007', '1762750000000004'
            ]);
            expect(res.body.total).toBe(6);
            expect(res.body.page).toBe(1);
        });

        it('should return the requested page and limit', async () => {
            const res = await request(app).get('/view-tasks').query({ page: 2, limit: 2 });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual(['1762750000000003', '1762750000000007']);
            expect(res.body.totalPages).toBe(3);
        });

        it('should return 400 for an invalid page', async () => {
            const res = await request(app).get('/view-tasks').query({ page: 0 });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Invalid page. Page must be a whole number of 1 or more');
        });

        it('should return 400 for an invalid limit', async () => {
            const res = await request(app).get('/view-tasks').query({ limit: 100 });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Invalid limit. Limit must be a whole number from 1 to 50');
        });

        it('should return an empty list when there are no tasks', async () => {
            await fs.writeFile(TASKS_FILE, '[]', 'utf8');
            const res = await request(app).get('/view-tasks');

            expect(res.status).toBe(200);
            expect(res.body.tasks).toEqual([]);
            expect(res.body.total).toBe(0);
        });

        it('should return an empty list when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get('/view-tasks');

            expect(res.status).toBe(200);
            expect(res.body.tasks).toEqual([]);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get('/view-tasks');

            expect(res.status).toBe(500);
        });
    });

    describe('GET filter and sort tasks', () => {
        it('should search tasks by keyword', async () => {
            const res = await request(app).get('/filter-sort-tasks').query({ search: 'groceries' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual(['1762750000000007']);
        });

        it('should filter tasks by status', async () => {
            const res = await request(app).get('/filter-sort-tasks').query({ status: 'Pending' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.every(t => t.status === 'Pending')).toBe(true);
            expect(res.body.total).toBe(2);
        });

        it('should filter tasks by priority', async () => {
            const res = await request(app).get('/filter-sort-tasks').query({ priority: 'Low' });

            expect(res.status).toBe(200);
            expect(res.body.total).toBe(2);
        });

        it('should filter tasks by category', async () => {
            const res = await request(app).get('/filter-sort-tasks').query({ category: 'School' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual(['1762750000000001']);
        });

        it('should sort tasks by title in descending order', async () => {
            const res = await request(app).get('/filter-sort-tasks').query({ sortBy: 'title', order: 'desc' });

            expect(res.status).toBe(200);
            expect(res.body.tasks[0].title).toBe('Test Backend APIs');
        });

        it('should combine search, filter and sort', async () => {
            const res = await request(app)
                .get('/filter-sort-tasks')
                .query({ status: 'Pending', priority: 'Low', sortBy: 'title', order: 'asc' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual(['1762750000000007', '1762750000000005']);
        });

        it('should return an empty list when nothing matches', async () => {
            const res = await request(app).get('/filter-sort-tasks').query({ search: 'zzz' });

            expect(res.status).toBe(200);
            expect(res.body.tasks).toEqual([]);
        });

        it.each([
            [{ status: 'Done' }, 'Invalid status. Use Pending, In Progress or Completed'],
            [{ priority: 'Urgent' }, 'Invalid priority. Use High, Medium or Low'],
            [{ sortBy: 'colour' }, 'Invalid sort option. Use deadline, priority, title, status, category'],
            [{ order: 'sideways' }, 'Invalid sort order. Use asc or desc'],
            [{ search: 'a'.repeat(51) }, 'Search text must be 50 characters or fewer'],
            [{ category: 'c'.repeat(51) }, 'Category must be 50 characters or fewer']
        ])('should return 400 for invalid query %j', async (query, message) => {
            const res = await request(app).get('/filter-sort-tasks').query(query);

            expect(res.status).toBe(400);
            expect(res.body.message).toBe(message);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get('/filter-sort-tasks');
            expect(res.status).toBe(500);
        });

        it('should return an empty list when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get('/filter-sort-tasks');
            expect(res.status).toBe(200);
            expect(res.body.tasks).toEqual([]);
        });

        it.each([
            [{ page: 0 }, { page: 1 }],
            [{ limit: 100 }, { limit: 50 }]
        ])('should correct invalid paging %j', async (query, expected) => {
            const res = await request(app).get('/filter-sort-tasks').query(query);

            expect(res.status).toBe(200);
            expect(res.body).toMatchObject(expected);
        });
    });

    describe('GET view task details', () => {

        it('should return zeros when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get('/view-task-stats');
            expect(res.status).toBe(200);
            expect(res.body.total).toBe(0);
        });
        
        it('should return the task with the given id', async () => {
            const res = await request(app).get('/view-task-details/1762750000000003');

            expect(res.status).toBe(200);
            expect(res.body.title).toBe('Test Backend APIs');
        });

        it('should return 404 when the task id does not exist', async () => {
            const res = await request(app).get('/view-task-details/999');

            expect(res.status).toBe(404);
            expect(res.body.message).toBe('Task not found');
        });

        it('should return 404 when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get('/view-task-details/1762750000000001');

            expect(res.status).toBe(404);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get('/view-task-details/1762750000000001');

            expect(res.status).toBe(500);
        });
        it('should return zeros when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get('/view-task-stats');
            expect(res.status).toBe(200);
            expect(res.body.total).toBe(0);
        });
    });

    describe('GET view categories', () => {
        it('should return each category with its task count', async () => {
            const res = await request(app).get('/view-categories');

            expect(res.status).toBe(200);
            expect(res.body).toEqual([
                { name: 'Development', count: 4 },
                { name: 'Personal', count: 1 },
                { name: 'School', count: 1 }
            ]);
        });

        it('should return an empty array when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get('/view-categories');

            expect(res.status).toBe(200);
            expect(res.body).toEqual([]);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get('/view-categories');

            expect(res.status).toBe(500);
        });
    });

    describe('GET view task statistics', () => {
        it('should return counts and percentages for each status', async () => {
            const res = await request(app).get('/view-task-stats');

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                total: 6, pending: 2, inProgress: 2, completed: 2,
                pendingPct: 33.3, inProgressPct: 33.3, completedPct: 33.3
            });
        });

        it('should return zeros when there are no tasks', async () => {
            await fs.writeFile(TASKS_FILE, '[]', 'utf8');
            const res = await request(app).get('/view-task-stats');

            expect(res.status).toBe(200);
            expect(res.body.total).toBe(0);
            expect(res.body.pendingPct).toBe(0);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get('/view-task-stats');

            expect(res.status).toBe(500);
        });
    });
});