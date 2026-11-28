// Check that both installation guides are reachable before login.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {join} = require('node:path');
const frontend = join(__dirname, '..', '..', 'frontend');
const auth = fs.readFileSync(join(frontend, 'src', 'features', 'auth', 'AuthScreen.jsx'), 'utf8');
assert.ok(auth.includes('href="install.html#android"'), 'Android instructions before login');
assert.ok(auth.includes('href="install.html#iphone"'), 'iPhone instructions before login');
const instructions = fs.readFileSync(join(frontend, 'install.html'), 'utf8');
assert.ok(!instructions.includes('<script'), 'Instructions need neither JavaScript nor login');
for (const text of ['id="iphone"', 'Safari', 'Поделиться', 'На экран Домой', 'Открыть как веб-приложение', 'Добавить', 'id="android"', 'Chrome', 'Создать ярлык']) assert.ok(instructions.includes(text), text);
assert.ok(!instructions.includes(' download='), 'Both platforms use browser installation');
assert.ok(fs.readFileSync(join(frontend, 'src', 'styles', 'install.css'),'utf8').includes('@media(max-width:480px)'));
console.log('PASS: pre-login installation links, offline guide and responsive rules');
