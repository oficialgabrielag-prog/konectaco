import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { VerificationReport } from './types';

function resolveLocalBin(rootDir: string, name: string): string {
  const local = path.join(rootDir, 'node_modules', '.bin', name);
  return fs.existsSync(local) ? local : name;
}

const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'eval()', regex: /\beval\s*\(/ },
  { label: 'localStorage', regex: /\blocalStorage\b/ },
  { label: 'Cloudflare/D1', regex: /\b(?:D1Database|wrangler|@cloudflare)\b/ },
  { label: 'service_role secret', regex: /service_role/i }
];

export function scanPackageSecurity(pkgDirs: string[], rootDir: string): string[] {
  const violations: string[] = [];
  for (const pkgDir of pkgDirs) {
    const srcDir = path.join(pkgDir, 'src');
    if (!fs.existsSync(srcDir)) continue;
    const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.ts'));
    for (const file of files) {
      const fullPath = path.join(srcDir, file);
      const content = fs.readFileSync(fullPath, 'utf8');
      if (!content.trim()) {
        violations.push(`Ficheiro vazio detetado: ${path.relative(rootDir, fullPath)}`);
        continue;
      }
      for (const rule of FORBIDDEN_PATTERNS) {
        if (rule.regex.test(content)) {
          violations.push(`Violação de segurança (${rule.label}) em ${path.relative(rootDir, fullPath)}`);
        }
      }
    }
  }
  return violations;
}

export function verifyPackageDirs(
  rootDir: string,
  pkgDirs: string[],
  scope: 'batch' | 'full',
  domainTsConfigs: string[] = []
): VerificationReport {
  const startMs = Date.now();
  const tscBin = resolveLocalBin(rootDir, 'tsc');
  const tsxBin = resolveLocalBin(rootDir, 'tsx');

  const securityViolations = scanPackageSecurity(pkgDirs, rootDir);
  const typecheckErrors: string[] = [];

  // Prefer compiling at domain-level tsconfig when available (orders of magnitude faster)
  if (domainTsConfigs.length > 0) {
    for (const relTsConfig of domainTsConfigs) {
      try {
        execFileSync(tscBin, ['-p', path.join(rootDir, relTsConfig)], {
          cwd: rootDir,
          stdio: 'pipe'
        });
      } catch (err: any) {
        typecheckErrors.push(`${relTsConfig}: ${err?.stdout?.toString() || err?.message}`);
      }
    }
  } else {
    for (const pkgDir of pkgDirs) {
      const tsConfig = path.join(pkgDir, 'tsconfig.json');
      if (!fs.existsSync(tsConfig)) continue;
      try {
        execFileSync(tscBin, ['-p', tsConfig], {
          cwd: rootDir,
          stdio: 'pipe'
        });
      } catch (err: any) {
        typecheckErrors.push(`${path.relative(rootDir, pkgDir)}: ${err?.stdout?.toString() || err?.message}`);
      }
    }
  }

  // Collect all test files for the target packages
  const testFiles: string[] = [];
  for (const pkgDir of pkgDirs) {
    const testsDir = path.join(pkgDir, 'tests');
    if (!fs.existsSync(testsDir)) continue;
    for (const entry of fs.readdirSync(testsDir)) {
      if (entry.endsWith('.test.ts')) {
        testFiles.push(path.join(testsDir, entry));
      }
    }
  }

  let passedTestFiles = 0;
  let failedTestFiles = 0;
  let passedAssertions = 0;

  // Run tests in chunks of up to 40 test files per tsx process for fast isolated execution
  const chunkSize = 40;
  for (let i = 0; i < testFiles.length; i += chunkSize) {
    const chunk = testFiles.slice(i, i + chunkSize);
    try {
      const out = execFileSync(tsxBin, ['--test', ...chunk], {
        cwd: rootDir,
        stdio: 'pipe'
      }).toString();
      passedTestFiles += chunk.length;
      const passMatch = out.match(/# pass (\d+)/);
      passedAssertions += passMatch ? Number(passMatch[1]) : chunk.length;
    } catch {
      // Fallback one by one to isolate exact failing file
      for (const tf of chunk) {
        try {
          const singleOut = execFileSync(tsxBin, ['--test', tf], {
            cwd: rootDir,
            stdio: 'pipe'
          }).toString();
          passedTestFiles++;
          const passMatch = singleOut.match(/# pass (\d+)/);
          passedAssertions += passMatch ? Number(passMatch[1]) : 1;
        } catch {
          failedTestFiles++;
        }
      }
    }
  }

  return {
    scope,
    packagesChecked: pkgDirs.length,
    passedTestFiles,
    failedTestFiles,
    passedAssertions,
    typecheckPassed: typecheckErrors.length === 0,
    typecheckErrors,
    securityViolations,
    durationMs: Date.now() - startMs
  };
}
