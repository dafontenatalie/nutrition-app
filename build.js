#!/usr/bin/env node
const { execSync } = require('child_process');
const path = require('path');

const run = (cmd, cwd) => {
  console.log(`\n> ${cmd} (in ${cwd})`);
  execSync(cmd, { cwd: path.join(__dirname, cwd), stdio: 'inherit' });
};

run('npm install', 'server');
run('npm install', 'client');
run('npm run build', 'client');
console.log('\nBuild complete.');
