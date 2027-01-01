const fs = require('fs').promises;
const path = require('path');
const v8toIstanbul = require('v8-to-istanbul');
const reports = require('istanbul-reports');
const { createContext } = require('istanbul-lib-report');
const { createCoverageMap } = require('istanbul-lib-coverage');

const coverageDir = path.join(process.cwd(), 'coverage/temp'); // Playwright v8 coverage
const istanbulCoverageDir = path.join(process.cwd(), 'coverage/frontend'); // Final report output

// Minimum coverage (%) required for the frontend (Additional Feature 1)
const THRESHOLD = 80;

async function convertCoverage() {
  // Exit if no coverage data exists
  try {
    await fs.access(coverageDir);
  } catch {
    console.log('No coverage data found.');
    return;
  }

  const coverageMap = createCoverageMap();
  const files = await fs.readdir(coverageDir);

  for (const file of files) {
    if (!file.endsWith('.json')) continue;

    const v8Coverage = JSON.parse(await fs.readFile(path.join(coverageDir, file), 'utf-8'));

    for (const entry of v8Coverage) {
      if (!entry.url || !entry.source) continue;

      // Skip non-JS files, node_modules, or external URLs (except localhost)
      let pathname;
      try {
        pathname = entry.url.startsWith('http') || entry.url.startsWith('file://')
          ? new URL(entry.url).pathname
          : entry.url;
      } catch {
        pathname = entry.url;
      }

      // Only report on my own view-task files
      if (!/\/js\/ChloeOngJingYi-[^/]*\.js$/.test(pathname)) continue;

      if (!pathname.endsWith('.js') ||
          (entry.url.startsWith('http') && !entry.url.includes('localhost')) ||
          entry.url.includes('node_modules')) {
        console.warn(`Skipping file: ${entry.url}`);
        continue;
      }

      // Handle Windows file paths
      const filePath = entry.url.startsWith('file://')
        ? pathname.replace(/^\/([a-zA-Z]:)/, '$1') // /C:/path -> C:/path
        : pathname;

      try {
        const converter = v8toIstanbul("public/" + filePath, 0, { source: entry.source });
        await converter.load();
        converter.applyCoverage(entry.functions);
        coverageMap.merge(converter.toIstanbul());
      } catch (err) {
        console.warn(`Skipping coverage for ${entry.url}: ${err.message}`);
      }
    }
  }

  if (!Object.keys(coverageMap.data).length) {
    console.log('No coverage data was converted.');
    return;
  }

  // Ensure output directory exists
  try {
    await fs.access(istanbulCoverageDir);
  } catch {
    await fs.mkdir(istanbulCoverageDir, { recursive: true });
  }

  // Generate HTML and lcov reports, and the table in the terminal
  const context = createContext({ dir: istanbulCoverageDir, coverageMap });
  ['html', 'lcovonly', 'text'].forEach(type => reports.create(type).execute(context));

  // Coverage threshold: fail if any metric is below THRESHOLD
  const summary = coverageMap.getCoverageSummary().toJSON();
  const metrics = ['statements', 'branches', 'functions', 'lines'];
  metrics.forEach(m => {
    const status = summary[m].pct >= THRESHOLD ? 'PASS' : 'FAIL';
    console.log(`${status}  ${m}: ${summary[m].pct}% (threshold ${THRESHOLD}%)`);
  });
  const failed = metrics.filter(m => summary[m].pct < THRESHOLD);

  console.log(`Coverage report generated in ${istanbulCoverageDir}`);

  if (failed.length > 0) {
    console.error(`Coverage threshold of ${THRESHOLD}% not met for: ${failed.join(', ')}`);
    process.exit(1);
  }
}

convertCoverage();