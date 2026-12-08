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
 *   translate-x-*              ->  with an rtl: counterpart on its line
 *
 * Centring (left-1/2 or left-[50%] with a -50% translate) is symmetric and
 * stays physical, and so does a translate keyed on the side Radix placed a
 * popup on (data-[side=left]). Anything else that must stay physical takes a
 * `physical-direction-ok` comment on its line.
 *
 * Not checked: the style keys left and right (style={{ left: 8 }}), which a
 * viewport rectangle or a chart margin rightly uses; when the side follows
 * the reading direction, use insetInlineStart and insetInlineEnd.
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

// A horizontal translate moves along the reading direction, so it needs an
// rtl: counterpart on its line, unless it centres or follows Radix's side
const unpairedTranslates = (line) =>
	line.includes('rtl:')
		? []
		: line
				.split(/[\s'"`{}()]+/)
				.filter((token) => /(?:^|:)-?translate-x-/.test(token))
				.filter(
					(token) =>
						!/translate-x-(?:1\/2|\[-?50%\])!?$/.test(token) &&
						!token.includes('data-[side=')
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
			const where = `${path.relative(root, file)}:${index + 1}`;
			for (const match of line.matchAll(physical)) {
				problems.push(`${where}: ${match[0]}`);
			}
			for (const token of unpairedTranslates(line)) {
				problems.push(`${where}: ${token} (no rtl: counterpart)`);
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
