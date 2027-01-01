import { test, expect } from '@playwright/test';
import fs from 'fs/promises';
import path from 'path';
import './playwright-coverage.js';

const BASE_URL = 'http://localhost:5050';
const TASKS_FILE = path.resolve('utils/tasks.json');

// Known test data written to tasks.json before every test
const testTasks = [
  { id: '1762750000000001', title: 'Complete DevOps Assignment', description: 'Set up Docker & CI/CD pipeline', category: 'School', priority: 'High', status: 'In Progress', deadline: '2026-11-10' },
  { id: '1762750000000003', title: 'Test Backend APIs', description: 'Verify CRUD endpoints & status codes', category: 'Development', priority: 'High', status: 'Completed', deadline: '2026-11-12' },
  { id: '1762750000000004', title: 'Dockerize Node.js App', description: 'Create multi-stage Dockerfile', category: 'Development', priority: 'Medium', status: 'In Progress', deadline: '2026-11-18' },
  { id: '1762750000000005', title: 'Setup GitHub Actions Workflow', description: 'Automated test suite and lint checks', category: 'Development', priority: 'Low', status: 'Pending', deadline: '2026-11-20' },
  { id: '1762750000000006', title: 'Create Pull Request', description: 'Open a PR for the view-task branch', category: 'Development', priority: 'High', status: 'Completed', deadline: '2026-11-09' },
  { id: '1762750000000007', title: 'Buy Groceries', description: 'Milk, eggs, bread and fruit', category: 'Personal', priority: 'Low', status: 'Pending', deadline: '2026-11-12' }
];

let originalData = null; // the real tasks.json, restored after all tests

test.beforeAll(async () => {
  try {
    originalData = await fs.readFile(TASKS_FILE, 'utf-8');
  } catch (err) {
    originalData = null;
  }
});

test.beforeEach(async () => {
  await fs.writeFile(TASKS_FILE, JSON.stringify(testTasks, null, 2), 'utf-8');
});

test.afterAll(async () => {
  // put the real tasks.json back
  if (originalData === null) {
    await fs.rm(TASKS_FILE, { force: true });
  } else {
    await fs.writeFile(TASKS_FILE, originalData, 'utf-8');
  }
});

test.describe('View Task Frontend Tests', () => {

  // ---------- Page load ----------
  test('Page loads with the correct title and heading', async ({ page }) => {
    await page.goto(BASE_URL);

    await expect(page).toHaveTitle('TaskFlow');
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible();
  });

  // ---------- View tasks ----------
  test('View Tasks - first page shows 5 tasks sorted by deadline', async ({ page }) => {
    await page.goto(BASE_URL);

    await expect(page.locator('#tableContent tr')).toHaveCount(5);
    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Create Pull Request',
      'Complete DevOps Assignment',
      'Test Backend APIs',
      'Buy Groceries',
      'Dockerize Node.js App'
    ]);
  });

  test('View Tasks - a task row shows its category, priority, status and deadline', async ({ page }) => {
    await page.goto(BASE_URL);

    const row = page.locator('#tableContent tr', { hasText: 'Buy Groceries' });

    await expect(row.locator('.task-description')).toHaveText('Milk, eggs, bread and fruit');
    await expect(row.locator('td').nth(1)).toHaveText('Personal');
    await expect(row.locator('td').nth(2)).toHaveText('Low');
    await expect(row.locator('td').nth(3)).toHaveText('Pending');
    await expect(row.locator('td').nth(4)).toHaveText('12 Nov 2026');
  });

  test('View Tasks - only completed tasks are marked as done', async ({ page }) => {
    await page.goto(BASE_URL);

    const completedRow = page.locator('#tableContent tr', { hasText: 'Test Backend APIs' });
    const pendingRow = page.locator('#tableContent tr', { hasText: 'Buy Groceries' });

    await expect(completedRow.locator('.task-title')).toHaveClass(/task-done/);
    await expect(pendingRow.locator('.task-title')).not.toHaveClass(/task-done/);
  });

  test('View Tasks - task count and showing text are correct', async ({ page }) => {
    await page.goto(BASE_URL);

    await expect(page.locator('#taskCount')).toHaveText('6 tasks');
    await expect(page.locator('#showingText')).toHaveText('Showing 1 to 5 of 6 tasks');
  });

  // ---------- Summary cards ----------
  test('Summary - cards show the total and the count for each status', async ({ page }) => {
    await page.goto(BASE_URL);

    await expect(page.locator('#statTotal')).toHaveText('6');
    await expect(page.locator('#statPending')).toHaveText('2');
    await expect(page.locator('#statInProgress')).toHaveText('2');
    await expect(page.locator('#statCompleted')).toHaveText('2');
    await expect(page.locator('#pctPending')).toHaveText('33.3% load');
    await expect(page.locator('#pctInProgress')).toHaveText('33.3% load');
    await expect(page.locator('#pctCompleted')).toHaveText('33.3% done');
  });

  // ---------- Categories ----------
  test('Categories - dropdown lists the categories found in the tasks', async ({ page }) => {
    await page.goto(BASE_URL);

    await expect(page.locator('#filterCategory option')).toHaveText([
      'All Categories',
      'Development',
      'Personal',
      'School'
    ]);
  });

  // ---------- Paging ----------
  test('Paging - go to page 2 and back to page 1', async ({ page }) => {
    await page.goto(BASE_URL);

    const pagination = page.locator('#pagination');
    const rows = page.locator('#tableContent tr');

    // page 1: Previous and the current page button are disabled
    await expect(rows).toHaveCount(5);
    await expect(pagination.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await expect(pagination.getByRole('button', { name: '1', exact: true })).toBeDisabled();

    // page 2 has the last task
    await pagination.getByRole('button', { name: '2', exact: true }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Setup GitHub Actions Workflow');
    await expect(page.locator('#showingText')).toHaveText('Showing 6 to 6 of 6 tasks');
    await expect(pagination.getByRole('button', { name: 'Next' })).toBeDisabled();

    // back to page 1
    await pagination.getByRole('button', { name: 'Previous' }).click();
    await expect(rows).toHaveCount(5);
    await expect(page.locator('#showingText')).toHaveText('Showing 1 to 5 of 6 tasks');
  });

  // ---------- Search ----------
  test('Search - finds a task by its title', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('groceries');

    await expect(page.locator('#tableContent tr')).toHaveCount(1);
    await expect(page.locator('#tableContent tr').first()).toContainText('Buy Groceries');
    await expect(page.locator('#taskCount')).toHaveText('1 tasks');
  });

  test('Search - finds a task by its description', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('dockerfile');

    await expect(page.locator('#tableContent tr')).toHaveCount(1);
    await expect(page.locator('#tableContent tr').first()).toContainText('Dockerize Node.js App');
  });

  test('Search - ignores upper and lower case', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('PULL REQUEST');

    await expect(page.locator('#tableContent tr')).toHaveCount(1);
    await expect(page.locator('#tableContent tr').first()).toContainText('Create Pull Request');
  });

  test('Search - the x button clears the search', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('groceries');
    await expect(page.locator('#tableContent tr')).toHaveCount(1);

    await page.getByRole('button', { name: 'Clear search' }).click();

    await expect(page.locator('#searchInput')).toHaveValue('');
    await expect(page.locator('#tableContent tr')).toHaveCount(5);
  });

  test('Search - shows "No tasks found" when nothing matches', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('zzz');

    await expect(page.locator('#emptyState')).toBeVisible();
    await expect(page.locator('#tableWrapper')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'No tasks found' })).toBeVisible();
    await expect(page.locator('#emptyMessage')).toContainText('zzz');
  });

  test('Search - "Clear Filters & Search" brings the table back', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('zzz');
    await expect(page.locator('#emptyState')).toBeVisible();

    await page.locator('#emptyState').getByRole('button', { name: 'Clear Filters & Search' }).click();

    await expect(page.locator('#emptyState')).toBeHidden();
    await expect(page.locator('#tableWrapper')).toBeVisible();
    await expect(page.locator('#tableContent tr')).toHaveCount(5);
  });

  // ---------- Filters ----------
  test('Filter - by status', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#filterStatus').selectOption('Pending');

    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Buy Groceries',
      'Setup GitHub Actions Workflow'
    ]);
    await expect(page.locator('#taskCount')).toHaveText('2 tasks');
  });

  test('Filter - by category', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#filterCategory').selectOption('Development');

    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Create Pull Request',
      'Test Backend APIs',
      'Dockerize Node.js App',
      'Setup GitHub Actions Workflow'
    ]);
    await expect(page.locator('#taskCount')).toHaveText('4 tasks');
  });

  test('Filter - by priority', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#filterPriority').selectOption('High');

    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Create Pull Request',
      'Complete DevOps Assignment',
      'Test Backend APIs'
    ]);
  });

  test('Filter - status and priority together', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#filterStatus').selectOption('Completed');
    await page.locator('#filterPriority').selectOption('High');

    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Create Pull Request',
      'Test Backend APIs'
    ]);
  });

  test('Filter - shows "No tasks found" when no task matches the filters', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#filterCategory').selectOption('School');
    await page.locator('#filterStatus').selectOption('Completed');

    await expect(page.locator('#emptyState')).toBeVisible();
    await expect(page.locator('#emptyMessage')).toContainText('matching your filters');
  });

  test('Filter - the Clear button resets the search, filters and sort', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('a');
    await page.locator('#filterStatus').selectOption('Pending');
    await page.locator('#sortBy').selectOption('title:desc');
    await expect(page.locator('#tableContent tr')).toHaveCount(2);

    await page.getByRole('button', { name: 'Clear', exact: true }).click();

    await expect(page.locator('#searchInput')).toHaveValue('');
    await expect(page.locator('#filterStatus')).toHaveValue('');
    await expect(page.locator('#sortBy')).toHaveValue('deadline:asc');
    await expect(page.locator('#tableContent tr')).toHaveCount(5);
  });

  // ---------- Sort ----------
  test('Sort - by title A-Z', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#sortBy').selectOption('title:asc');

    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Buy Groceries',
      'Complete DevOps Assignment',
      'Create Pull Request',
      'Dockerize Node.js App',
      'Setup GitHub Actions Workflow'
    ]);
  });

  test('Sort - by deadline, latest first', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#sortBy').selectOption('deadline:desc');

    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Setup GitHub Actions Workflow',
      'Dockerize Node.js App',
      'Test Backend APIs',
      'Buy Groceries',
      'Complete DevOps Assignment'
    ]);
  });

  test('Sort - by priority, high first', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#sortBy').selectOption('priority:desc');

    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Complete DevOps Assignment',
      'Test Backend APIs',
      'Create Pull Request',
      'Dockerize Node.js App',
      'Setup GitHub Actions Workflow'
    ]);
  });

  // ---------- Task details ----------
  test('Task Details - the Details button opens a pop-up with the task information', async ({ page }) => {
    await page.goto(BASE_URL);

    const row = page.locator('#tableContent tr', { hasText: 'Dockerize Node.js App' });
    await row.getByRole('button', { name: 'Details' }).click();

    await expect(page.locator('#taskDetailsModal')).toBeVisible();
    await expect(page.locator('#taskDetailsContent td')).toHaveText([
      'Dockerize Node.js App',
      'Create multi-stage Dockerfile',
      'Development',
      'Medium',
      'In Progress',
      '18 Nov 2026'
    ]);
  });

  test('Task Details - clicking the task title also opens the pop-up', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#tableContent .task-title', { hasText: 'Buy Groceries' }).click();

    await expect(page.locator('#taskDetailsModal')).toBeVisible();
    await expect(page.locator('#taskDetailsContent')).toContainText('Milk, eggs, bread and fruit');
  });

  test('Task Details - the Close button closes the pop-up', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#tableContent tr', { hasText: 'Buy Groceries' })
      .getByRole('button', { name: 'Details' }).click();
    await expect(page.locator('#taskDetailsModal')).toBeVisible();

    await page.locator('#taskDetailsModal .modal-footer').getByRole('button', { name: 'Close' }).click();

    await expect(page.locator('#taskDetailsModal')).toBeHidden();
  });

  test('Task Details - shows "Task not found" if the task was removed', async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page.locator('#tableContent tr')).toHaveCount(5);

    // remove the task from the file after the page has loaded
    const withoutTask = testTasks.filter(t => t.title !== 'Buy Groceries');
    await fs.writeFile(TASKS_FILE, JSON.stringify(withoutTask, null, 2), 'utf-8');

    await page.locator('#tableContent tr', { hasText: 'Buy Groceries' })
      .getByRole('button', { name: 'Details' }).click();

    await expect(page.locator('#errorMessage')).toBeVisible();
    await expect(page.locator('#errorMessage')).toHaveText('Task not found');
  });

  // ---------- Empty and error states ----------
  test('Empty State - shows "No tasks found" and zero counts when there are no tasks', async ({ page }) => {
    await fs.writeFile(TASKS_FILE, '[]', 'utf-8');
    await page.goto(BASE_URL);

    await expect(page.locator('#emptyState')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No tasks found' })).toBeVisible();
    await expect(page.locator('#emptyMessage')).toContainText("You don't have any tasks yet");
    await expect(page.locator('#taskCount')).toHaveText('0 tasks');
    await expect(page.locator('#statTotal')).toHaveText('0');
    await expect(page.locator('#pctPending')).toHaveText('0% load');
  });

  test('Error - shows the error message when the server fails to load the tasks', async ({ page }) => {
    // pretend the server returns an error for the task list
    await page.route('**/view-tasks*', route => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Server problem' })
    }));

    await page.goto(BASE_URL);

    await expect(page.locator('#errorMessage')).toBeVisible();
    await expect(page.locator('#errorMessage')).toHaveText('Server problem');
  });

  // ---------- Edge cases ----------
  test('Edge - the search box only accepts 50 characters', async ({ page }) => {
    await page.goto(BASE_URL);

    // type 60 characters like a user would; the box stops at its 50 character limit
    await page.locator('#searchInput').pressSequentially('a'.repeat(60));

    await expect(page.locator('#searchInput')).toHaveValue('a'.repeat(50));
  });

  test('Edge - a search of exactly 50 characters is accepted', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('a'.repeat(50));

    // nothing matches, but there is no error message
    await expect(page.locator('#emptyState')).toBeVisible();
    await expect(page.locator('#errorMessage')).toBeHidden();
  });

  test('Edge - a search made only of spaces is ignored', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('zzz');
    await expect(page.locator('#emptyState')).toBeVisible();

    await page.locator('#searchInput').fill('   ');

    await expect(page.locator('#emptyState')).toBeHidden();
    await expect(page.locator('#tableContent tr')).toHaveCount(5);
    await expect(page.locator('#taskCount')).toHaveText('6 tasks');
  });

  test('Edge - HTML typed in the search box is shown as plain text', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('<b>x</b>');

    await expect(page.locator('#emptyState')).toBeVisible();
    await expect(page.locator('#emptyMessage strong')).toHaveText('“<b>x</b>”');
    await expect(page.locator('#emptyMessage b')).toHaveCount(0);
  });

  test('Edge - a single task gives one page with Previous and Next disabled', async ({ page }) => {
    await fs.writeFile(TASKS_FILE, JSON.stringify([testTasks[5]], null, 2), 'utf-8');
    await page.goto(BASE_URL);

    const pagination = page.locator('#pagination');

    await expect(page.locator('#tableContent tr')).toHaveCount(1);
    await expect(page.locator('#taskCount')).toHaveText('1 tasks');
    await expect(page.locator('#showingText')).toHaveText('Showing 1 to 1 of 1 tasks');
    await expect(pagination.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await expect(pagination.getByRole('button', { name: '1', exact: true })).toBeDisabled();
    await expect(pagination.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  test('Edge - exactly 5 tasks fill one page and there is no page 2', async ({ page }) => {
    await fs.writeFile(TASKS_FILE, JSON.stringify(testTasks.slice(0, 5), null, 2), 'utf-8');
    await page.goto(BASE_URL);

    const pagination = page.locator('#pagination');

    await expect(page.locator('#tableContent tr')).toHaveCount(5);
    await expect(page.locator('#showingText')).toHaveText('Showing 1 to 5 of 5 tasks');
    await expect(pagination.getByRole('button', { name: '2', exact: true })).toHaveCount(0);
    await expect(pagination.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  test('Edge - a task with no description or deadline is shown and sorted last', async ({ page }) => {
    const incomplete = { id: '1762750000000099', title: 'No details task', category: 'Personal', priority: 'Low', status: 'Pending' };
    await fs.writeFile(TASKS_FILE, JSON.stringify([incomplete, testTasks[0]], null, 2), 'utf-8');
    await page.goto(BASE_URL);

    // the task without a deadline comes last, after the one with a deadline
    await expect(page.locator('#tableContent .task-title')).toHaveText([
      'Complete DevOps Assignment',
      'No details task'
    ]);

    const row = page.locator('#tableContent tr', { hasText: 'No details task' });
    await expect(row.locator('.task-description')).toHaveCount(0);
    await expect(row.locator('td').nth(4)).toHaveText('-');
  });

  // ---------- More error cases ----------
  test('Error - an alert is shown when the categories cannot be loaded', async ({ page }) => {
    const alerts = [];
    page.on('dialog', async dialog => {
      alerts.push(dialog.message());
      await dialog.accept();
    });
    await page.route('**/view-categories', route => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Server problem' })
    }));

    await page.goto(BASE_URL);

    await expect.poll(() => alerts).toContain('Unable to load categories!');
    // the rest of the page still works
    await expect(page.locator('#tableContent tr')).toHaveCount(5);
  });

  test('Error - an alert is shown when the task summary cannot be loaded', async ({ page }) => {
    const alerts = [];
    page.on('dialog', async dialog => {
      alerts.push(dialog.message());
      await dialog.accept();
    });
    await page.route('**/view-task-stats', route => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Server problem' })
    }));

    await page.goto(BASE_URL);

    await expect.poll(() => alerts).toContain('Unable to load task summary!');
    await expect(page.locator('#statTotal')).toHaveText('0');
    await expect(page.locator('#tableContent tr')).toHaveCount(5);
  });

  test('Error - shows the server message when searching or filtering fails', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.route('**/filter-sort-tasks*', route => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Filter problem' })
    }));

    await page.locator('#filterStatus').selectOption('Pending');

    await expect(page.locator('#errorMessage')).toBeVisible();
    await expect(page.locator('#errorMessage')).toHaveText('Filter problem');
  });

  test('Error - shows a default message when the server gives no reason', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.route('**/filter-sort-tasks*', route => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({})
    }));

    await page.locator('#filterStatus').selectOption('Pending');

    await expect(page.locator('#errorMessage')).toHaveText('Unable to filter/sort tasks!');
  });

  test('Error - shows a message when the server cannot be reached while loading', async ({ page }) => {
    await page.route('**/view-tasks*', route => route.abort());

    await page.goto(BASE_URL);

    await expect(page.locator('#errorMessage')).toHaveText('Unable to reach the server. Please try again.');
  });

  test('Error - shows a message when the server cannot be reached while filtering', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.route('**/filter-sort-tasks*', route => route.abort());

    await page.locator('#filterPriority').selectOption('High');

    await expect(page.locator('#errorMessage')).toHaveText('Unable to reach the server. Please try again.');
  });

  // The dropdowns only offer valid choices, so these tests add an invalid choice
  // with a script to check that the page rejects it before sending any request
  const invalidChoices = [
    { name: 'status', select: '#filterStatus', value: 'Done', message: 'Invalid status selected. Choose Pending, In Progress or Completed.' },
    { name: 'priority', select: '#filterPriority', value: 'Urgent', message: 'Invalid priority selected. Choose High, Medium or Low.' },
    { name: 'sort option', select: '#sortBy', value: 'colour:asc', message: 'Invalid sort option selected.' },
    { name: 'category (over 50 characters)', select: '#filterCategory', value: 'c'.repeat(51), message: 'Category is too long.' }
  ];

  for (const choice of invalidChoices) {
    test(`Error - an invalid ${choice.name} is rejected before any request is sent`, async ({ page }) => {
      await page.goto(BASE_URL);
      // wait for the categories to load, because the page rebuilds that dropdown when they arrive
      await expect(page.locator('#filterCategory option')).toHaveCount(4);

      let requestSent = false;
      page.on('request', request => {
        if (request.url().includes('/filter-sort-tasks')) requestSent = true;
      });

      await page.evaluate(({ select, value }) => {
        document.querySelector(select).add(new Option(value, value));
      }, choice);
      await page.locator(choice.select).selectOption(choice.value);

      await expect(page.locator('#errorMessage')).toHaveText(choice.message);
      expect(requestSent).toBe(false);
    });
  }

  test('Error - search text over 50 characters is rejected before any request is sent', async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page.locator('#tableContent tr')).toHaveCount(5);

    let requestSent = false;
    page.on('request', request => {
      if (request.url().includes('/filter-sort-tasks')) requestSent = true;
    });

    // the box stops typing at 50, so set a longer value with a script
    await page.evaluate(() => {
      document.getElementById('searchInput').value = 'a'.repeat(51);
      filterSortTasks(1);
    });

    await expect(page.locator('#errorMessage')).toHaveText('Search text must be 50 characters or fewer.');
    expect(requestSent).toBe(false);
  });

  // ---------- Extra tests ----------
  test('Paging - the Next button goes to page 2', async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page.locator('#tableContent tr')).toHaveCount(5);

    await page.locator('#pagination').getByRole('button', { name: 'Next' }).click();

    await expect(page.locator('#tableContent tr')).toHaveCount(1);
    await expect(page.locator('#tableContent tr').first()).toContainText('Setup GitHub Actions Workflow');
    await expect(page.locator('#showingText')).toHaveText('Showing 6 to 6 of 6 tasks');
  });

  test('Search - finds a task by its category', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('#searchInput').fill('personal');

    await expect(page.locator('#tableContent tr')).toHaveCount(1);
    await expect(page.locator('#tableContent tr').first()).toContainText('Buy Groceries');
  });

  test('Search - searching from page 2 goes back to page 1', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.locator('#pagination').getByRole('button', { name: '2', exact: true }).click();
    await expect(page.locator('#showingText')).toHaveText('Showing 6 to 6 of 6 tasks');

    await page.locator('#searchInput').fill('groceries');

    await expect(page.locator('#tableContent tr').first()).toContainText('Buy Groceries');
    await expect(page.locator('#tableContent tr')).toHaveCount(1);
    await expect(page.locator('#showingText')).toHaveText('Showing 1 to 1 of 1 tasks');
  });

  test('Error - shows the error message when task details fail to load', async ({ page }) => {
    await page.route('**/view-task-details/*', route => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Details problem' })
    }));
    await page.goto(BASE_URL);
    await expect(page.locator('#tableContent tr')).toHaveCount(5);

    await page.locator('#tableContent tr', { hasText: 'Buy Groceries' })
      .getByRole('button', { name: 'Details' }).click();

    await expect(page.locator('#errorMessage')).toHaveText('Details problem');
    await expect(page.locator('#taskDetailsModal')).toBeHidden();
  });
});