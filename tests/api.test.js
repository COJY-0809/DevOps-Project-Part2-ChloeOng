const request = require('supertest');
const fs = require('fs').promises;
const path = require('path');
const { app, server } = require('../index');

// ---- CHANGE THESE to match the routes in your index.js ----
const ROUTES = {
    viewTasks: '/view-tasks',
    filterTasks: '/filter-sort-tasks',
    viewTask: '/view-task-details',   // used as /view-task-details/:id
    viewCategories: '/view-categories',
    viewStats: '/view-task-stats'
};

const TASKS_FILE = path.join('utils', 'tasks.json');

// Known test data written to tasks.json before every test
const testTasks = [
    { id: 1, title: 'Write report', description: 'Final year report', category: 'School', priority: 'High', status: 'Pending', deadline: '2026-12-20' },
    { id: 2, title: 'Buy groceries', description: 'Milk and eggs', category: 'Home', priority: 'Low', status: 'Completed', deadline: '2026-12-10' },
    { id: 3, title: 'Gym session', description: 'Leg day', category: 'Health', priority: 'Medium', status: 'In Progress', deadline: '2026-12-15' },
    { id: 4, title: 'Read book', description: 'Chapter 5', priority: 'Low', status: 'Pending' }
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
            const res = await request(app).get(ROUTES.viewTasks);

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual([2, 3, 1, 4]);
            expect(res.body.total).toBe(4);
            expect(res.body.page).toBe(1);
        });

        it('should return the requested page and limit', async () => {
            const res = await request(app).get(ROUTES.viewTasks).query({ page: 2, limit: 2 });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual([1, 4]);
            expect(res.body.totalPages).toBe(2);
        });

        it('should return 400 for an invalid page', async () => {
            const res = await request(app).get(ROUTES.viewTasks).query({ page: 0 });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Invalid page. Page must be a whole number of 1 or more');
        });

        it('should return 400 for an invalid limit', async () => {
            const res = await request(app).get(ROUTES.viewTasks).query({ limit: 100 });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Invalid limit. Limit must be a whole number from 1 to 50');
        });

        it('should return an empty list when there are no tasks', async () => {
            await fs.writeFile(TASKS_FILE, '[]', 'utf8');
            const res = await request(app).get(ROUTES.viewTasks);

            expect(res.status).toBe(200);
            expect(res.body.tasks).toEqual([]);
            expect(res.body.total).toBe(0);
        });

        it('should return an empty list when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get(ROUTES.viewTasks);

            expect(res.status).toBe(200);
            expect(res.body.tasks).toEqual([]);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get(ROUTES.viewTasks);

            expect(res.status).toBe(500);
        });
    });

    describe('GET filter and sort tasks', () => {
        it('should search tasks by keyword', async () => {
            const res = await request(app).get(ROUTES.filterTasks).query({ search: 'report' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual([1]);
        });

        it('should filter tasks by status', async () => {
            const res = await request(app).get(ROUTES.filterTasks).query({ status: 'Pending' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.every(t => t.status === 'Pending')).toBe(true);
            expect(res.body.total).toBe(2);
        });

        it('should filter tasks by priority', async () => {
            const res = await request(app).get(ROUTES.filterTasks).query({ priority: 'Low' });

            expect(res.status).toBe(200);
            expect(res.body.total).toBe(2);
        });

        it('should filter tasks by category', async () => {
            const res = await request(app).get(ROUTES.filterTasks).query({ category: 'School' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual([1]);
        });

        it('should sort tasks by title in descending order', async () => {
            const res = await request(app).get(ROUTES.filterTasks).query({ sortBy: 'title', order: 'desc' });

            expect(res.status).toBe(200);
            expect(res.body.tasks[0].title).toBe('Write report');
        });

        it('should combine search, filter and sort', async () => {
            const res = await request(app)
                .get(ROUTES.filterTasks)
                .query({ status: 'Pending', priority: 'Low', sortBy: 'title', order: 'asc' });

            expect(res.status).toBe(200);
            expect(res.body.tasks.map(t => t.id)).toEqual([4]);
        });

        it('should return an empty list when nothing matches', async () => {
            const res = await request(app).get(ROUTES.filterTasks).query({ search: 'zzz' });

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
            const res = await request(app).get(ROUTES.filterTasks).query(query);

            expect(res.status).toBe(400);
            expect(res.body.message).toBe(message);
        });
    });

    describe('GET view task details', () => {
        it('should return the task with the given id', async () => {
            const res = await request(app).get(`${ROUTES.viewTask}/3`);

            expect(res.status).toBe(200);
            expect(res.body.title).toBe('Gym session');
        });

        it('should return 404 when the task id does not exist', async () => {
            const res = await request(app).get(`${ROUTES.viewTask}/999`);

            expect(res.status).toBe(404);
            expect(res.body.message).toBe('Task not found');
        });

        it('should return 404 when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get(`${ROUTES.viewTask}/1`);

            expect(res.status).toBe(404);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get(`${ROUTES.viewTask}/1`);

            expect(res.status).toBe(500);
        });
    });

    describe('GET view categories', () => {
        it('should return each category with its task count', async () => {
            const res = await request(app).get(ROUTES.viewCategories);

            expect(res.status).toBe(200);
            expect(res.body).toEqual([
                { name: 'Health', count: 1 },
                { name: 'Home', count: 1 },
                { name: 'School', count: 1 },
                { name: 'Uncategorised', count: 1 }
            ]);
        });

        it('should return an empty array when tasks.json does not exist', async () => {
            await fs.rm(TASKS_FILE, { force: true });
            const res = await request(app).get(ROUTES.viewCategories);

            expect(res.status).toBe(200);
            expect(res.body).toEqual([]);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get(ROUTES.viewCategories);

            expect(res.status).toBe(500);
        });
    });

    describe('GET view task statistics', () => {
        it('should return counts and percentages for each status', async () => {
            const res = await request(app).get(ROUTES.viewStats);

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                total: 4, pending: 2, inProgress: 1, completed: 1,
                pendingPct: 50, inProgressPct: 25, completedPct: 25
            });
        });

        it('should return zeros when there are no tasks', async () => {
            await fs.writeFile(TASKS_FILE, '[]', 'utf8');
            const res = await request(app).get(ROUTES.viewStats);

            expect(res.status).toBe(200);
            expect(res.body.total).toBe(0);
            expect(res.body.pendingPct).toBe(0);
        });

        it('should return 500 when tasks.json is corrupted', async () => {
            await fs.writeFile(TASKS_FILE, '{ not valid json', 'utf8');
            const res = await request(app).get(ROUTES.viewStats);

            expect(res.status).toBe(500);
        });
    });
});