import { test } from '@playwright/test';
import fs from 'fs/promises';
import path from 'path';

const coverageDir = path.join(process.cwd(), 'coverage/temp');

test.beforeEach(async ({ page, browserName }) => {
  // Collect JavaScript coverage only in Chromium
  if (browserName === 'chromium') {
    await page.coverage.startJSCoverage();
  }
});

test.afterEach(async ({ page, browserName }, testInfo) => {
  if (browserName === 'chromium') {
    // Stop collecting JavaScript coverage
    const coverage = await page.coverage.stopJSCoverage();

    // Ensure the coverage directory exists
    await fs.mkdir(coverageDir, { recursive: true });

    // Save coverage data for this test
    const fileName = `v8-coverage-${testInfo.title.replace(/[\W_]+/g, '-')}.json`;
    const filePath = path.join(coverageDir, fileName);
    await fs.writeFile(filePath, JSON.stringify(coverage, null, 2), 'utf-8');

    console.log(`Coverage saved: ${filePath}`);
  }
});