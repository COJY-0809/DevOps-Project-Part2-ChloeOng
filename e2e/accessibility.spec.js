import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'fs/promises';
import path from 'path';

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

// WCAG 2.0 and 2.1, level A and AA
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

let originalData = null; // the real tasks.json, restored after all tests

// Print each violation in a readable form (shown in the terminal and the report)
function describeViolations(violations) {
  return violations
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n   ${v.nodes.map((n) => n.target.join(' ')).join('\n   ')}`)
    .join('\n');
}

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
  if (originalData === null) {
    await fs.rm(TASKS_FILE, { force: true });
  } else {
    await fs.writeFile(TASKS_FILE, originalData, 'utf-8');
  }
});

test.describe('View Task Accessibility Tests (WCAG A/AA)', () => {

  test('Task list page has no accessibility violations', async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page.locator('#tableContent tr')).toHaveCount(5); // wait for the tasks to load

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

    expect(results.violations, describeViolations(results.violations)).toEqual([]);
  });

  test('Empty state has no accessibility violations', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.locator('#searchInput').fill('zzz');
    await expect(page.locator('#emptyState')).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

    expect(results.violations, describeViolations(results.violations)).toEqual([]);
  });

  test('Task details pop-up has no accessibility violations', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.locator('#tableContent tr', { hasText: 'Buy Groceries' })
      .getByRole('button', { name: 'Details' }).click();
    await expect(page.locator('#taskDetailsModal')).toBeVisible();
    await page.waitForTimeout(500); // let the pop-up animation finish

    const results = await new AxeBuilder({ page })
      .include('#taskDetailsModal')
      .withTags(WCAG_TAGS)
      .analyze();

    expect(results.violations, describeViolations(results.violations)).toEqual([]);
  });
});