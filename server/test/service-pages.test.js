import test from 'node:test';
import assert from 'node:assert/strict';
import { SERVICE_PAGES, serviceForSearch } from '@souqna/shared/services';
import { sectionPageDescription, sectionPageTitle } from '@souqna/shared/catalog';

test('service pages: titles and descriptions fit what Google shows, and none repeats another', () => {
  const pages = Object.values(SERVICE_PAGES);
  for (const p of pages) {
    assert.ok(p.title.length <= 60, `${p.title} (${p.title.length})`);
    assert.ok(p.description.length >= 90 && p.description.length <= 160, `${p.name}: ${p.description.length}`);
    assert.ok(p.sections.length && p.faq.length >= 3);
  }
  assert.equal(new Set(pages.map((p) => p.title)).size, pages.length);
});

test('a search about a service leads to its page; a search for a product does not', () => {
  for (const s of ['تصميم تيشيرت باسمي', 'طباعة هودي', 'يونيفورم', 'تيشيرت تخرج']) assert.equal(serviceForSearch(s), '/custom-design', s);
  for (const s of ['جهاز العروسة', 'تجهيز عروسة', 'شوار العروسه']) assert.equal(serviceForSearch(s), '/jihaz', s);
  for (const s of ['فستان', 'هودي مطبوع', 'عروسة اطفال', 'ترنج نايك تك', 'لانجري للعروس', '']) assert.equal(serviceForSearch(s), null, s);
});

test('section titles: the words people search with, never too long', () => {
  assert.match(sectionPageTitle('بلانكيت حريمي'), /^بلانكيت حريمي \| صور وأسعار/);
  assert.match(sectionPageTitle('حريمي'), /^ملابس حريمي/);
  assert.ok(sectionPageTitle('بيجامات وملابس بيت ونوم حريمي وقمصان').length <= 65);
  assert.match(sectionPageDescription('بدل رجالي', 42), /^42 موديل بدل رجالي/);
  assert.doesNotMatch(sectionPageDescription('بدل رجالي', 3), /3/);
});
