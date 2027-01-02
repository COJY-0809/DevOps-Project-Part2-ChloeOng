// Backend unit tests for the view-task feature
const fs = require('fs').promises;
const { getPage, validatePaging } = require('../utils/ChloeOngJingYi-PageUtil');
const { filterSortTasks, sortTasks } = require('../utils/ChloeOngJingYi-FilterSortTaskUtil');
const { viewCategories } = require('../utils/ChloeOngJingYi-ViewCategoriesUtil');
const { viewTaskDetails } = require('../utils/ChloeOngJingYi-ViewTaskDetailsUtil');
const { viewTaskStats } = require('../utils/ChloeOngJingYi-ViewTaskStatsUtil');
const { viewTasks } = require('../utils/ChloeOngJingYi-ViewTaskUtil');

// Mock the 'fs' module so we never touch the real tasks.json
jest.mock('fs', () => ({
    promises: {
        readFile: jest.fn(),
        writeFile: jest.fn(),
    }
}));

// helpers (fake file errors and sample data)
const enoent = () => Object.assign(new Error('no such file'), { code: 'ENOENT' });
const eacces = () => Object.assign(new Error('permission denied'), { code: 'EACCES' });

const sampleTasks = () => [
    { id: '1762750000000001', title: 'Complete DevOps Assignment', description: 'Set up Docker & CI/CD pipeline', category: 'School', priority: 'High', status: 'In Progress', deadline: '2026-11-10' },
    { id: '1762750000000003', title: 'Test Backend APIs', description: 'Verify CRUD endpoints & status codes', category: 'Development', priority: 'High', status: 'Completed', deadline: '2026-11-12' },
    { id: '1762750000000004', title: 'Dockerize Node.js App', description: 'Create multi-stage Dockerfile', category: 'Development', priority: 'Medium', status: 'In Progress', deadline: '2026-11-18' },
    { id: '1762750000000005', title: 'Setup GitHub Actions Workflow', description: 'Automated test suite and lint checks', category: 'Development', priority: 'Low', status: 'Pending', deadline: '2026-11-20' },
    { id: '1762750000000006', title: 'Create Pull Request', description: 'Open a PR for the view-task branch', category: 'Development', priority: 'High', status: 'Completed', deadline: '2026-11-09' },
    { id: '1762750000000007', title: 'Buy Groceries', description: 'Milk, eggs, bread and fruit', category: 'Personal', priority: 'Low', status: 'Pending', deadline: '2026-11-12' }
];

describe('Unit Tests for View Task Utils', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    // validatePaging
    describe('validatePaging', () => {
        it('returns null when page and limit are not given', () => {
            expect(validatePaging(undefined, undefined)).toBeNull();
        });

        it('returns null when page and limit are empty strings', () => {
            expect(validatePaging('', '')).toBeNull();
        });

        it('returns null for valid page and limit', () => {
            expect(validatePaging('2', '10')).toBeNull();
        });

        it('accepts the limit boundary values 1 and 50', () => {
            expect(validatePaging('1', '1')).toBeNull();
            expect(validatePaging('1', '50')).toBeNull();
        });

        it.each(['0', '-1', 'abc', '1.5'])('rejects invalid page "%s"', (page) => {
            expect(validatePaging(page, undefined)).toBe('Invalid page. Page must be a whole number of 1 or more');
        });

        it.each(['0', '51', 'abc', '-5', '2.5'])('rejects invalid limit "%s"', (limit) => {
            expect(validatePaging('1', limit)).toBe('Invalid limit. Limit must be a whole number from 1 to 50');
        });
    });

    // getPage
    describe('getPage', () => {
        const items = Array.from({ length: 12 }, (_, i) => ({ id: i + 1 }));

        it('uses page 1 and limit 5 by default', () => {
            const result = getPage(items);
            expect(result.page).toBe(1);
            expect(result.limit).toBe(5);
            expect(result.total).toBe(12);
            expect(result.totalPages).toBe(3);
            expect(result.tasks.map(t => t.id)).toEqual([1, 2, 3, 4, 5]);
        });

        it('returns the requested page', () => {
            const result = getPage(items, '2', '5');
            expect(result.tasks.map(t => t.id)).toEqual([6, 7, 8, 9, 10]);
        });

        it('returns a shorter last page', () => {
            const result = getPage(items, '3', '5');
            expect(result.tasks.map(t => t.id)).toEqual([11, 12]);
        });

        it('moves a page beyond the last page back to the last page', () => {
            const result = getPage(items, '99', '5');
            expect(result.page).toBe(3);
            expect(result.tasks.length).toBe(2);
        });

        it('caps the limit at 50', () => {
            expect(getPage(items, '1', '500').limit).toBe(50);
        });

        it('falls back to the default limit for 0 or non-numeric limit', () => {
            expect(getPage(items, '1', '0').limit).toBe(5);
            expect(getPage(items, '1', 'abc').limit).toBe(5);
        });

        it('raises a negative limit to 1', () => {
            expect(getPage(items, '1', '-3').limit).toBe(1);
        });

        it('falls back to page 1 for a non-numeric or negative page', () => {
            expect(getPage(items, 'abc', '5').page).toBe(1);
            expect(getPage(items, '-2', '5').page).toBe(1);
        });

        it('returns an empty page with totalPages 1 for an empty list', () => {
            expect(getPage([], 1, 5)).toEqual({ tasks: [], total: 0, page: 1, limit: 5, totalPages: 1 });
        });
    });

    // sortTasks
    describe('sortTasks', () => {
        const ids = (list) => list.map(t => t.id);

        it('sorts by priority ascending (Low to High)', () => {
            expect(sortTasks(sampleTasks(), 'priority', 'asc').map(t => t.priority))
                .toEqual(['Low', 'Low', 'Medium', 'High', 'High', 'High']);
        });

        it('sorts by priority descending (High first)', () => {
            expect(sortTasks(sampleTasks(), 'priority', 'desc')[0].priority).toBe('High');
        });

        it('ranks a missing or unknown priority lowest', () => {
            const tasks = [{ id: 1, priority: 'High' }, { id: 2 }, { id: 3, priority: 'Unknown' }];
            expect(sortTasks(tasks, 'priority', 'asc')[2].id).toBe(1);
        });

        it('ranks a task with no priority below one with a priority, in either position', () => {
            const a = [{ id: 1, priority: 'Low' }, { id: 2 }];
            expect(ids(sortTasks(a, 'priority', 'asc'))).toEqual([2, 1]);
            expect(ids(sortTasks([...a].reverse(), 'priority', 'asc'))).toEqual([2, 1]);
        });

        it('sorts by status in workflow order (Pending, In Progress, Completed)', () => {
            const sorted = sortTasks(sampleTasks(), 'status', 'asc');
            expect(sorted.map(t => t.status)).toEqual(['Pending', 'Pending', 'In Progress', 'In Progress', 'Completed', 'Completed']);
        });

        it('ranks a task with no status below one with a status, in either position', () => {
            const a = [{ id: 1, status: 'Pending' }, { id: 2 }];
            expect(ids(sortTasks(a, 'status', 'asc'))).toEqual([2, 1]);
            expect(ids(sortTasks([...a].reverse(), 'status', 'asc'))).toEqual([2, 1]);
        });

        it('sorts by status descending', () => {
            expect(sortTasks(sampleTasks(), 'status', 'desc')[0].status).toBe('Completed');
        });

        it('sorts by deadline ascending (earliest first)', () => {
            expect(ids(sortTasks(sampleTasks(), 'deadline', 'asc')).slice(0, 3)).toEqual(['1762750000000006', '1762750000000001', '1762750000000003']);
        });

        it('sorts by deadline descending (latest first)', () => {
            expect(ids(sortTasks(sampleTasks(), 'deadline', 'desc')).slice(0, 3)).toEqual(['1762750000000005', '1762750000000004', '1762750000000003']);
        });

        it('always puts tasks without a deadline last, in either order', () => {
            const tasks = [...sampleTasks(), { id: 'no-deadline', title: 'No deadline task' }];
            expect(sortTasks(tasks, 'deadline', 'asc').pop().id).toBe('no-deadline');
            expect(sortTasks(tasks, 'deadline', 'desc').pop().id).toBe('no-deadline');
        });

        it('keeps the relative order when no task has a deadline', () => {
            const tasks = [{ id: 1 }, { id: 2 }, { id: 3 }];
            expect(ids(sortTasks(tasks, 'deadline', 'asc'))).toEqual([1, 2, 3]);
        });

        it('puts a task with a deadline before one without when the deadline-less task comes second', () => {
            const tasks = [{ id: 1, deadline: '2026-01-01' }, { id: 2 }];
            expect(ids(sortTasks(tasks, 'deadline', 'asc'))).toEqual([1, 2]);
            expect(ids(sortTasks([...tasks].reverse(), 'deadline', 'asc'))).toEqual([1, 2]);
        });

        it('sorts by title alphabetically, ignoring case', () => {
            const tasks = [{ id: 1, title: 'banana' }, { id: 2, title: 'Apple' }, { id: 3, title: 'cherry' }];
            expect(ids(sortTasks(tasks, 'title', 'asc'))).toEqual([2, 1, 3]);
            expect(ids(sortTasks(tasks, 'title', 'desc'))).toEqual([3, 1, 2]);
        });

        it('sorts by category and treats a missing category as empty text', () => {
            const tasks = [{ id: 1, category: 'Work' }, { id: 2 }, { id: 3, category: 'Home' }];
            expect(ids(sortTasks(tasks, 'category', 'asc'))).toEqual([2, 3, 1]);
        });

        it('returns a new array and does not change the original', () => {
            const original = sampleTasks();
            const copy = JSON.parse(JSON.stringify(original));
            const sorted = sortTasks(original, 'priority', 'desc');
            expect(sorted).not.toBe(original);
            expect(original).toEqual(copy);
        });

        it('returns an empty array for an empty list', () => {
            expect(sortTasks([], 'title', 'asc')).toEqual([]);
        });
    });

    // filterSortTasks
    describe('filterSortTasks', () => {
        // validation (400)
        it('rejects search text longer than 50 characters', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'a'.repeat(51) } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            // Extract the response
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Search text must be 50 characters or fewer');
            expect(fs.readFile).not.toHaveBeenCalled();
        });

        it('accepts search text of exactly 50 characters', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'a'.repeat(50) } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
        });

        it('rejects a category longer than 50 characters', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { category: 'c'.repeat(51) } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Category must be 50 characters or fewer');
        });

        it('rejects an invalid status', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { status: 'Done' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Invalid status. Use Pending, In Progress or Completed');
        });

        it('rejects an invalid priority', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { priority: 'Urgent' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Invalid priority. Use High, Medium or Low');
        });

        it('rejects an invalid sort option', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { sortBy: 'colour' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Invalid sort option. Use deadline, priority, title, status, category');
        });

        it('rejects an invalid sort order', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { order: 'sideways' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Invalid sort order. Use asc or desc');
        });

        // success (200)
        it('returns all tasks sorted by deadline ascending by default', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.total).toBe(6);
            expect(response.tasks.map(t => t.id)).toEqual([
                '1762750000000006', '1762750000000001', '1762750000000003', '1762750000000007', '1762750000000004'
            ]);
        });

        it('sorts descending when order is desc', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { sortBy: 'title', order: 'desc' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks[0].title).toBe('Test Backend APIs');
        });

        it('sorts ascending when order is asc', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { sortBy: 'title', order: 'asc' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks[0].title).toBe('Buy Groceries');
        });

        it('searches the title', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'pull request' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['1762750000000006']);
        });

        it('searches the description', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'dockerfile' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['1762750000000004']);
        });

        it('searches the category', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'personal' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['1762750000000007']);
        });

        it('ignores case and surrounding spaces in the search', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: '  GROCERIES  ' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['1762750000000007']);
        });

        it('ignores a search made only of spaces', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: '   ' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.total).toBe(6);
        });

        it('returns an empty list when the search matches nothing', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'zzz' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks).toEqual([]);
            expect(response.total).toBe(0);
        });

        it('searches safely when tasks have missing text fields', async () => {
            const mockData = JSON.stringify([{ id: 1 }, { id: 2, title: 'xylophone' }]);
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'x' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual([2]);
        });

        it('filters by status', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { status: 'Pending' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id).sort()).toEqual(['1762750000000005', '1762750000000007']);
        });

        it('filters by priority', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { priority: 'Low' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id).sort()).toEqual(['1762750000000005', '1762750000000007']);
        });

        it('filters by category', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { category: 'School' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['1762750000000001']);
        });

        it('treats tasks with no category as Uncategorised when filtering', async () => {
            const mockData = JSON.stringify([...sampleTasks(), { id: 'no-category', title: 'No category task' }]);
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { category: 'Uncategorised' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['no-category']);
        });

        it('combines search, status and priority filters', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { search: 'git', status: 'Pending', priority: 'Low' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['1762750000000005']);
        });

        it('applies paging to the filtered result', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { page: '2', limit: '2' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.page).toBe(2);
            expect(response.limit).toBe(2);
            expect(response.tasks.length).toBe(2);
            expect(response.totalPages).toBe(3);
        });

        // file problems
        it('returns an empty result when tasks.json does not exist', async () => {
            fs.readFile.mockRejectedValue(enoent());
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks).toEqual([]);
            expect(response.total).toBe(0);
        });

        it('returns 500 when the file cannot be read', async () => {
            fs.readFile.mockRejectedValue(eacces());
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('permission denied');
        });

        it('returns 500 when tasks.json holds invalid JSON', async () => {
            fs.readFile.mockResolvedValue('{ not valid json');
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
        });
            it('accepts a category of exactly 50 characters', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);

            const req = { query: { category: 'c'.repeat(50) } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await filterSortTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
        });
        
    });

    // viewCategories
    describe('viewCategories', () => {
        it('returns each category with its task count, sorted by name', async () => {
            const mockData = JSON.stringify([
                { category: 'Work' }, { category: 'School' }, { category: 'Work' }
            ]);
            fs.readFile.mockResolvedValue(mockData);
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewCategories(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response).toEqual([{ name: 'School', count: 1 }, { name: 'Work', count: 2 }]);
        });

        it('groups tasks with no category under Uncategorised', async () => {
            const mockData = JSON.stringify([{ title: 'a' }, { title: 'b', category: '' }]);
            fs.readFile.mockResolvedValue(mockData);
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewCategories(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response).toEqual([{ name: 'Uncategorised', count: 2 }]);
        });

        it('returns an empty array when there are no tasks', async () => {
            fs.readFile.mockResolvedValue('[]');
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewCategories(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response).toEqual([]);
        });

        it('returns an empty array when tasks.json does not exist', async () => {
            fs.readFile.mockRejectedValue(enoent());
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewCategories(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response).toEqual([]);
        });

        it('returns 500 for any other file error', async () => {
            fs.readFile.mockRejectedValue(eacces());
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewCategories(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('permission denied');
        });

        it('returns 500 when tasks.json holds invalid JSON', async () => {
            fs.readFile.mockResolvedValue('oops');
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewCategories(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
        });
    });

    // viewTaskDetails
    describe('viewTaskDetails', () => {
        it('returns the task with the matching id', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);
            const req = { params: { id: '1762750000000003' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskDetails(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.title).toBe('Test Backend APIs');
        });

        it('matches the id whether it is a string or a number', async () => {
            const mockData = JSON.stringify([{ id: '7', title: 'String id' }]);
            fs.readFile.mockResolvedValue(mockData);
            const req = { params: { id: 7 } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskDetails(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.title).toBe('String id');
        });

        it('returns 404 when no task has that id', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);
            const req = { params: { id: '999' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskDetails(req, res);
            expect(res.status).toHaveBeenCalledWith(404);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Task not found');
        });

        it('returns 404 when the task list is empty', async () => {
            fs.readFile.mockResolvedValue('[]');
            const req = { params: { id: '1' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskDetails(req, res);
            expect(res.status).toHaveBeenCalledWith(404);
        });

        it('returns 404 when tasks.json does not exist', async () => {
            fs.readFile.mockRejectedValue(enoent());
            const req = { params: { id: '1' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskDetails(req, res);
            expect(res.status).toHaveBeenCalledWith(404);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Task not found');
        });

        it('returns 500 for any other file error', async () => {
            fs.readFile.mockRejectedValue(eacces());
            const req = { params: { id: '1' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskDetails(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('permission denied');
        });
        
        it('returns 500 when tasks.json holds invalid JSON', async () => {
            fs.readFile.mockResolvedValue('oops');
            const req = { params: { id: '1' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskDetails(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
        });
    });

    // viewTasksStats
    describe('viewTaskStats', () => {
        it('returns the count and percentage for each status', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskStats(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response).toEqual({
                total: 6, pending: 2, inProgress: 2, completed: 2,
                pendingPct: 33.3, inProgressPct: 33.3, completedPct: 33.3
            });
        });

        it('rounds percentages down to 1 decimal place', async () => {
            const mockData = JSON.stringify([
                { status: 'Pending' }, { status: 'Completed' }, { status: 'Completed' }
            ]);
            fs.readFile.mockResolvedValue(mockData);
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskStats(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.pendingPct).toBe(33.3);
            expect(response.completedPct).toBe(66.6);
        });

        it('ignores tasks with an unknown status in the status counts', async () => {
            const mockData = JSON.stringify([{ status: 'Pending' }, { status: 'Archived' }]);
            fs.readFile.mockResolvedValue(mockData);
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskStats(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.total).toBe(2);
            expect(response.pending).toBe(1);
            expect(response.pendingPct).toBe(50);
        });

        it('returns zeros without dividing by zero when there are no tasks', async () => {
            fs.readFile.mockResolvedValue('[]');
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskStats(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response).toEqual({
                total: 0, pending: 0, inProgress: 0, completed: 0,
                pendingPct: 0, inProgressPct: 0, completedPct: 0
            });
        });

        it('returns zeros when tasks.json does not exist', async () => {
            fs.readFile.mockRejectedValue(enoent());
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskStats(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.total).toBe(0);
        });

        it('returns 500 for any other file error', async () => {
            fs.readFile.mockRejectedValue(eacces());
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskStats(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('permission denied');
        });

        it('returns 500 when tasks.json holds invalid JSON', async () => {
            fs.readFile.mockResolvedValue('oops');
            const req = {};
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTaskStats(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
        });
    });

    // viewTasks
    describe('viewTasks', () => {
        it('returns the first page of tasks sorted by deadline', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual([
                '1762750000000006', '1762750000000001', '1762750000000003', '1762750000000007', '1762750000000004'
            ]);
            expect(response.total).toBe(6);
            expect(response.page).toBe(1);
            expect(response.limit).toBe(5);
        });

        it('applies the requested page and limit', async () => {
            const mockData = JSON.stringify(sampleTasks());
            fs.readFile.mockResolvedValue(mockData);
            const req = { query: { page: '2', limit: '2' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks.map(t => t.id)).toEqual(['1762750000000003', '1762750000000007']);
            expect(response.totalPages).toBe(3);
        });

        it('returns 400 for an invalid page without reading the file', async () => {
            const req = { query: { page: '0' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Invalid page. Page must be a whole number of 1 or more');
            expect(fs.readFile).not.toHaveBeenCalled();
        });

        it('returns 400 for an invalid limit', async () => {
            const req = { query: { limit: '100' } };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(400);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('Invalid limit. Limit must be a whole number from 1 to 50');
        });

        it('returns an empty first page when the task list is empty', async () => {
            fs.readFile.mockResolvedValue('[]');
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response.tasks).toEqual([]);
        });

        it('returns an empty first page when tasks.json does not exist', async () => {
            fs.readFile.mockRejectedValue(enoent());
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(200);
            const response = res.json.mock.calls[0][0];

            expect(response).toEqual({ tasks: [], total: 0, page: 1, limit: 5, totalPages: 1 });
        });

        it('returns 500 for any other file error', async () => {
            fs.readFile.mockRejectedValue(eacces());
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
            const response = res.json.mock.calls[0][0];

            expect(response.message).toBe('permission denied');
        });

        it('returns 500 when tasks.json holds invalid JSON', async () => {
            fs.readFile.mockResolvedValue('oops');
            const req = { query: {} };
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

            await viewTasks(req, res);
            expect(res.status).toHaveBeenCalledWith(500);
        });
    });
});