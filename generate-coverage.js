const fs = require('fs');
const path = require('path');
const v8toIstanbul = require('v8-to-istanbul');
const libCoverage = require('istanbul-lib-coverage');
const libReport = require('istanbul-lib-report');
const reports = require('istanbul-reports');

// Where Playwright saved the raw V8 coverage, and where the final report goes
const tempDir = path.join(process.cwd(), 'coverage', 'temp');
const outputDir = path.join(process.cwd(), 'coverage', 'frontend');

// Minimum coverage (%) required for the frontend. Change this to 90 to see it fail.
const THRESHOLD = 80;

// Only report on our own frontend files (the view-task feature)
const isOwnFile = (url) =>
  /\/js\/ChloeOngJingYi-[^/]*\.js$/.test(url.split('?')[0]);

async function generate() {
  if (!fs.existsSync(tempDir)) {
    console.error('No coverage data found. Run "npm run test-frontend" first.');
    process.exit(1);
  }

  const coverageMap = libCoverage.createCoverageMap({});
  const files = fs.readdirSync(tempDir).filter((f) => f.endsWith('.json'));

  for (const file of files) {
    const entries = JSON.parse(fs.readFileSync(path.join(tempDir, file), 'utf-8'));

    for (const entry of entries) {
      // Skip libraries (jQuery, Bootstrap), node_modules and other people's files
      if (!entry.url || entry.url.includes('node_modules') || !isOwnFile(entry.url)) {
        continue;
      }

      // http://localhost:5050/js/xxx.js  ->  <project>/public/js/xxx.js
      const pathname = new URL(entry.url).pathname;
      const localPath = path.join(process.cwd(), 'public', pathname);

      const converter = v8toIstanbul(localPath, 0, { source: entry.source });
      await converter.load();
      converter.applyCoverage(entry.functions);
      coverageMap.merge(converter.toIstanbul());
    }
  }

  fs.mkdirSync(outputDir, { recursive: true });

  const context = libReport.createContext({
    dir: outputDir,
    coverageMap,
  });

  ['html', 'lcovonly', 'text-summary'].forEach((reporter) =>
    reports.create(reporter).execute(context)
  );

  // Table in the terminal
  reports.create('text').execute(context);

  // Coverage threshold: fail if any metric is below THRESHOLD
  const summary = coverageMap.getCoverageSummary().toJSON();
  const metrics = ['statements', 'branches', 'functions', 'lines'];
  const failed = metrics.filter((m) => summary[m].pct < THRESHOLD);

  metrics.forEach((m) => {
    const status = summary[m].pct >= THRESHOLD ? 'PASS' : 'FAIL';
    console.log(`${status}  ${m}: ${summary[m].pct}% (threshold ${THRESHOLD}%)`);
  });

  if (failed.length > 0) {
    console.error(`\nCoverage threshold of ${THRESHOLD}% not met for: ${failed.join(', ')}`);
    process.exit(1);
  }

  console.log(`Frontend coverage report generated in: ${outputDir}`);
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});