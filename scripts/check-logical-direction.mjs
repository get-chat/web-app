#!/usr/bin/env node
/*
 * Fails when src/ uses a physical left/right Tailwind utility, so the layout
 * keeps mirroring in right-to-left languages (Arabic). Use the logical one:
 *
 *   ml-* mr-* pl-* pr-*        ->  ms-* me-* ps-* pe-*
 *   left-* right-*             ->  inset-s-* inset-e-*
 *   text-left text-right       ->  text-start text-end
 *   rounded-l/r/tl/tr/bl/br    ->  rounded-s/e/ss/se/es/ee
 *   border-l border-r          ->  border-s border-e
 *   float-left float-right     ->  float-start float-end
 *   style marginLeft, paddingRight, borderLeft...
 *                              ->  marginInlineStart, paddingInlineEnd...
 *
 * Centring (left-1/2 or left-[50%] with a -50% translate) is symmetric and
 * stays physical. Anything else that must stay physical takes a
 * `physical-direction-ok` comment on its line.
 *
 * Run with `pnpm lint:direction`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');

// A utility starts at a class boundary: the start of a string, whitespace, a
// variant's colon or a leading "!"; it may be negative
const start = String.raw`(?<![\w\-/.\[\]#$@&%])-?`;
const value = String.raw`(?=\d|\[|\(|auto\b|full\b|px\b)`;
const centred = String.raw`(?!1/2\b|\[50%\])`;
const end = String.raw`(?![\w-])`;
const physical = new RegExp(
	[
		String.raw`${start}[mp][lr]-${value}`,
		String.raw`${start}(?:left|right)-${centred}${value}`,
		String.raw`${start}(?:text|float)-(?:left|right)${end}`,
		String.raw`${start}rounded-(?:[tb][lr]|[lr])(?![\w])`,
		String.raw`${start}border-[lr](?![\w])`,
		String.raw`${start}scroll-[mp][lr]-`,
		String.raw`\b(?:margin|padding|border)(?:Left|Right)\b`,
	].join('|'),
	'g'
);

const skip = new Set(['locales', 'EmojiData.json']);

const files = (dir) =>
	fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		if (skip.has(entry.name)) return [];
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) return files(full);
		return /\.(tsx?|jsx?)$/.test(entry.name) ? [full] : [];
	});

const problems = [];
for (const file of files(srcDir)) {
	fs.readFileSync(file, 'utf8')
		.split('\n')
		.forEach((line, index) => {
			if (line.includes('physical-direction-ok')) return;
			for (const match of line.matchAll(physical)) {
				problems.push(`${path.relative(root, file)}:${index + 1}: ${match[0]}`);
			}
		});
}

if (problems.length) {
	console.error(
		'Physical left/right utilities break the right-to-left layout; use ' +
			'the logical ones (see scripts/check-logical-direction.mjs):\n' +
			problems.join('\n')
	);
	process.exit(1);
}
