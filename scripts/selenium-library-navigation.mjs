import assert from 'node:assert/strict';
import { Builder, By, until } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome';

const required = ['E2E_BASE_URL', 'E2E_TEACHER_EMAIL', 'E2E_TEACHER_PASSWORD'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Variable obligatoire absente : ${key}`);
}

const baseUrl = process.env.E2E_BASE_URL.replace(/\/$/, '');
const timeout = Number(process.env.E2E_TIMEOUT_MS || 30000);
const driver = await new Builder().forBrowser('chrome').setChromeOptions(
  new chrome.Options().addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--window-size=1440,1100')
).build();

function xpathLiteral(value) {
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('"')) return `\"${value}\"`;
  return `concat(${value.split("'").map((part, index) => (index ? `\"'\"` : '') + `'${part}'`).join(', ')})`;
}

async function visible(locator, label) {
  const element = await driver.wait(until.elementLocated(locator), timeout, label);
  await driver.wait(until.elementIsVisible(element), timeout, label);
  return element;
}
async function openLibrary() {
  await driver.get(baseUrl);
  const email = await visible(By.id('login-email'), 'Formulaire de connexion');
  await email.sendKeys(process.env.E2E_TEACHER_EMAIL);
  await driver.findElement(By.id('login-password')).sendKeys(process.env.E2E_TEACHER_PASSWORD);
  await driver.findElement(By.css('form[aria-label="Connexion"] button[type="submit"]')).click();
  await clickLibrary();
}
async function clickLibrary() {
  const navButton = await driver.wait(until.elementLocated(By.xpath("//button[normalize-space(.)='Bibliothèque pédagogique']")), timeout,
    'Navigation professeur et accès à la Bibliothèque pédagogique');
  await driver.wait(until.elementIsVisible(navButton), timeout);
  await navButton.click();
  await visible(By.xpath("//h1[normalize-space(.)='Bibliothèque pédagogique']"), 'Catalogue pédagogique');
  await visible(By.css('button[aria-label^="Ouvrir Quiz :"], button[aria-label^="Ouvrir Exercice :"], button[aria-label^="Ouvrir Leçon :"]'),
    'Au moins une ressource dans la bibliothèque');
}
async function firstResource(prefix, label) {
  const button = await visible(By.css(`button[aria-label^="Ouvrir ${prefix} :"]`), `Ressource ${label} présente dans la bibliothèque`);
  const ariaLabel = await button.getAttribute('aria-label');
  const title = ariaLabel.slice(ariaLabel.indexOf(':') + 1).trim();
  const id = await button.findElement(By.xpath('ancestor::*[@data-library-resource-id][1]')).getAttribute('data-library-resource-id').catch(() => null);
  assert.ok(title.length > 0, `Le titre de la ressource ${label} doit être présent dans son libellé accessible.`);
  await button.click();
  return { title, id };
}
async function testQuiz() {
  const { title } = await firstResource('Quiz', 'quiz');
  const card = await visible(By.xpath(`//*[@data-library-resource-id and contains(., ${xpathLiteral(title)})]`), 'Carte du quiz sélectionné');
  assert.equal(await card.getAttribute('data-library-resource-id') !== '', true);
  assert.ok((await card.getText()).includes(title), 'La carte affichée doit être celle du quiz sélectionné.');
  assert.equal((await driver.findElements(By.xpath("//h2[normalize-space(.)='Modifier le Quiz']"))).length, 0,
    'Le clic bibliothèque doit afficher la carte, sans ouvrir automatiquement l’éditeur.');
  console.log('OK — quiz : carte exacte affichée et mise en évidence.');
}
async function testExercise() {
  await driver.navigate().refresh();
  await clickLibrary();
  const { title } = await firstResource('Exercice', 'exercice');
  await visible(By.css('nav[aria-label="Espaces du module exercices"]'), 'Ouverture de l’espace exercices');
  const input = await visible(By.xpath("//label[.//span[normalize-space(.)='Titre *']]/input"), 'Champ du titre de l’exercice');
  assert.equal(await input.getAttribute('value'), title, 'L’éditeur doit charger l’exercice exact sélectionné dans la bibliothèque.');
  assert.equal(await driver.findElement(By.css('nav[aria-label="Espaces du module exercices"] button[role="tab"][aria-selected="true"]')).getText().then(t => t.includes('Éditeur CRUD')), true,
    'Le module exercices doit être positionné dans l’éditeur CRUD.');
  console.log('OK — exercice : ouverture de l’éditeur CRUD et vérification de son titre exact.');
}
async function testLesson() {
  await driver.navigate().refresh();
  await clickLibrary();
  const { title } = await firstResource('Leçon', 'leçon');
  await visible(By.xpath(`//*[normalize-space(.)=${xpathLiteral(title)}]`), 'Aperçu de la leçon sélectionnée');
  assert.ok((await driver.findElements(By.xpath("//button[contains(.,'Aperçu élève')]"))).length > 0,
    'La leçon doit s’ouvrir dans son aperçu élève.');
  console.log('OK — leçon : ouverture de l’aperçu élève et vérification de son titre exact.');
}

try {
  await openLibrary();
  await testQuiz();
  await testExercise();
  await testLesson();
  console.log('SUCCÈS — navigation depuis la Bibliothèque vérifiée pour quiz, exercices et leçons.');
} catch (error) {
  try {
    const fs = await import('node:fs/promises');
    await fs.writeFile('library-navigation-failure.png', await driver.takeScreenshot());
    await fs.writeFile('library-navigation-failure.html', await driver.getPageSource());
  } catch {}
  throw error;
} finally {
  await driver.quit();
}
