'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const classifierSource = fs.readFileSync(path.join(__dirname, '../../assets/js/classifier.js'), 'utf8');
const adminSource = fs.readFileSync(path.join(__dirname, '../../assets/js/admin.js'), 'utf8');

function boot(markup) {
	const dom = new JSDOM(`<!doctype html><html><body><main id="wpbody-content">${markup}</main><span id="mpty-zen-status"></span><section id="mpty-zen-pause-panel"><button id="mpty-zen-toggle-reveal"></button><p id="mpty-zen-reveal-help"></p></section></body></html>`, {
		runScripts: 'outside-only',
		url: 'https://example.test/wp-admin/options-general.php'
	});
	dom.window.MPTYZen = {
		settings: { enabled: true, hidePromotionalNotices: true, hideReviewNags: true, hidePromotionalUI: true },
		revealKey: 'mpty_zen_test_reveal',
		strings: {}
	};
	dom.window.eval(classifierSource);
	dom.window.eval(adminSource);
	dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
	return dom;
}

function bootDuringParse(markup, pausedSession = null) {
	const dom = new JSDOM('<!doctype html><html><body><main id="wpbody-content"></main><span id="mpty-zen-status"></span><section id="mpty-zen-pause-panel"><button id="mpty-zen-toggle-reveal"></button><p id="mpty-zen-reveal-help"></p></section></body></html>', {
		runScripts: 'outside-only',
		url: 'https://example.test/wp-admin/options-general.php'
	});
	dom.window.MPTYZen = {
		settings: { enabled: true, hidePromotionalNotices: true, hideReviewNags: true, hidePromotionalUI: true },
		revealKey: 'mpty_zen_test_reveal',
		strings: {}
	};
	const NativeMutationObserver = dom.window.MutationObserver;
	const observerStats = { active: 0, maximumActive: 0 };
	dom.window.MutationObserver = class extends NativeMutationObserver {
		observe(...args) {
			if (!this.mptyZenActive) {
				this.mptyZenActive = true;
				observerStats.active++;
				observerStats.maximumActive = Math.max(observerStats.maximumActive, observerStats.active);
			}
			return super.observe(...args);
		}

		disconnect() {
			if (this.mptyZenActive) {
				this.mptyZenActive = false;
				observerStats.active--;
			}
			return super.disconnect();
		}
	};
	dom.mptyZenObserverStats = observerStats;
	if (pausedSession !== null) {
		dom.window.MPTYZen.isSettingsPage = true;
		dom.window.sessionStorage.setItem(dom.window.MPTYZen.revealKey, pausedSession);
	}
	dom.window.eval(classifierSource);
	dom.window.eval(adminSource);
	dom.window.document.getElementById('wpbody-content').insertAdjacentHTML('beforeend', markup);
	dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
	return dom;
}

function toggle(dom) {
	dom.window.document.getElementById('mpty-zen-toggle-reveal').click();
}

async function waitFor(dom, condition, timeout = 500) {
	const started = Date.now();
	while (!condition()) {
		if (Date.now() - started >= timeout) {
			return false;
		}
		await new Promise((resolve) => dom.window.setTimeout(resolve, 5));
	}
	return true;
}

for (const [name, declaration, expected, priority] of [
	['no inline display', '', '', ''],
	['display block', 'display:block', 'block', ''],
	['display flex', 'display:flex', 'flex', ''],
	['display grid', 'display:grid', 'grid', ''],
	['important display', 'display:flex !important', 'flex', 'important']
]) {
	test('Pause restores ' + name, () => {
		const dom = boot(`<div id="promo" class="notice promo-banner" style="${declaration}">Upgrade to Pro now</div>`);
		const promo = dom.window.document.getElementById('promo');
		assert.equal(promo.style.getPropertyValue('display'), 'none');
		toggle(dom);
		assert.equal(promo.style.getPropertyValue('display'), expected);
		assert.equal(promo.style.getPropertyPriority('display'), priority);
		dom.window.close();
	});
}

test('multiple Pause and Resume cycles preserve the original display state', () => {
	const dom = boot('<div id="promo" class="notice promo-banner" style="display:grid !important">Upgrade to Pro now</div>');
	const promo = dom.window.document.getElementById('promo');
	toggle(dom);
	assert.equal(promo.style.cssText, 'display: grid !important;');
	toggle(dom);
	assert.equal(promo.style.getPropertyValue('display'), 'none');
	toggle(dom);
	assert.equal(promo.style.cssText, 'display: grid !important;');
	dom.window.close();
});

test('Pause and Resume keep the visible operating status in sync', () => {
	const dom = boot('');
	const status = dom.window.document.getElementById('mpty-zen-status');
	const pausePanel = dom.window.document.getElementById('mpty-zen-pause-panel');
	assert.equal(status.textContent, 'Active');
	assert.equal(status.classList.contains('mpty-ui__badge--good'), true);
	assert.equal(pausePanel.classList.contains('mpty-ui__panel--attention'), false);
	toggle(dom);
	assert.equal(status.textContent, 'Paused');
	assert.equal(status.classList.contains('mpty-ui__badge--attention'), true);
	assert.equal(pausePanel.classList.contains('mpty-ui__panel--attention'), true);
	toggle(dom);
	assert.equal(status.textContent, 'Active');
	assert.equal(pausePanel.classList.contains('mpty-ui__panel--attention'), false);
	dom.window.close();
});

test('Resume after a paused reload rechecks relocated WordPress notices without exposing Zen controls', async () => {
	const offer = '<div id="offer" class="notice promo-banner" style="display:flex !important" aria-hidden="false">Upgrade to Pro now</div>';
	const first = boot(offer);
	toggle(first);
	const paused = first.window.sessionStorage.getItem(first.window.MPTYZen.revealKey);
	assert.equal(paused, '1');
	first.window.close();

	const dom = bootDuringParse(offer + `
		<div class="notice notice-warning">Security update required.</div>
		<div class="notice">Premium plan details are available in Settings.</div>
		<div class="notice promo-banner" id="changed">Upgrade to Pro now</div>
		<div class="mpty-zen-wrap">
			<hr class="wp-header-end">
			<div class="notice promo-banner">Upgrade to Pro now</div>
			<form action="options.php"><button>Upgrade settings</button></form>
		</div>`, paused);
	const { document } = dom.window;
	const promo = document.getElementById('offer');
	// WordPress moves notices after the header when the document is ready.
	document.querySelector('.wp-header-end').after(...document.querySelectorAll('#wpbody-content > .notice'));
	document.getElementById('changed').textContent = 'Payment failed.';
	assert.equal(document.getElementById('mpty-zen-status').textContent, 'Paused');
	assert.equal(promo.style.display, 'flex');
	toggle(dom);
	assert.equal(document.getElementById('mpty-zen-status').textContent, 'Active');
	assert.equal(promo.style.display, 'none');
	assert.equal(promo.getAttribute('aria-hidden'), 'true');
	assert.deepEqual([...document.querySelectorAll('.mpty-zen-suppressed')], [promo]);
	toggle(dom);
	assert.equal(promo.style.cssText, 'display: flex !important;');
	assert.equal(promo.getAttribute('aria-hidden'), 'false');
	toggle(dom);
	await new Promise((resolve) => dom.window.setTimeout(resolve, 20));
	assert.deepEqual([...document.querySelectorAll('.mpty-zen-suppressed')], [promo]);
	assert.equal(dom.mptyZenObserverStats.maximumActive, 1);
	dom.window.close();
});

test('Resume immediately suppresses the same parser-time promotion across repeated cycles', async () => {
	const dom = bootDuringParse('<div id="promo" class="notice promo-banner" style="display:flex !important" aria-hidden="false" data-mpty-zen-reason="original">Upgrade to Pro now</div>');
	const promo = dom.window.document.getElementById('promo');
	const button = dom.window.document.getElementById('mpty-zen-toggle-reveal');
	const help = dom.window.document.getElementById('mpty-zen-reveal-help');
	const zenWrap = dom.window.document.createElement('div');
	zenWrap.className = 'mpty-zen-wrap';
	dom.window.document.getElementById('wpbody-content').appendChild(zenWrap);

	assert.equal(await waitFor(dom, () => promo.style.getPropertyValue('display') === 'none'), true);
	zenWrap.appendChild(promo);
	for (let cycle = 0; cycle < 2; cycle++) {
		toggle(dom);
		assert.equal(promo.style.getPropertyValue('display'), 'flex');
		assert.equal(promo.style.getPropertyPriority('display'), 'important');
		assert.equal(promo.getAttribute('aria-hidden'), 'false');
		assert.equal(promo.getAttribute('data-mpty-zen-reason'), 'original');
		assert.equal(button.getAttribute('aria-pressed'), 'true');
		assert.equal(help.textContent, 'Zen is paused. Promotional content is currently visible.');

		toggle(dom);
		assert.equal(promo.style.getPropertyValue('display'), 'none');
		assert.equal(promo.getAttribute('aria-hidden'), 'true');
		assert.equal(promo.getAttribute('data-mpty-zen-reason'), 'promotion');
		assert.equal(button.getAttribute('aria-pressed'), 'false');
		assert.equal(help.textContent, 'Pause Zen to see everything plugins are displaying.');
	}
	assert.equal(dom.mptyZenObserverStats.active, 1);
	assert.equal(dom.mptyZenObserverStats.maximumActive, 1);

	const dynamicPromo = dom.window.document.createElement('div');
	dynamicPromo.className = 'notice promo-banner';
	dynamicPromo.textContent = 'Limited time special offer: upgrade now';
	const dynamicLegitimate = dom.window.document.createElement('div');
	dynamicLegitimate.className = 'notice notice-warning';
	dynamicLegitimate.textContent = 'Payment failed. Review the operational record.';
	dom.window.document.getElementById('wpbody-content').append(dynamicPromo, dynamicLegitimate);
	assert.equal(await waitFor(dom, () => dynamicPromo.style.getPropertyValue('display') === 'none'), true);
	assert.notEqual(dynamicLegitimate.style.getPropertyValue('display'), 'none');
	assert.equal(dom.mptyZenObserverStats.active, 1);
	assert.equal(dom.mptyZenObserverStats.maximumActive, 1);

	dom.window.close();
});

test('a functional panel is not hidden because it contains an Upgrade button', () => {
	const dom = boot('<section id="functional"><label>API key <input></label><button>Upgrade to Pro</button></section>');
	assert.notEqual(dom.window.document.getElementById('functional').style.display, 'none');
	dom.window.close();
});

test('a settings panel with a Pro badge remains visible', () => {
	const dom = boot('<form id="settings" action="options.php"><h2>Settings <span>Pro</span></h2><input name="api_key"></form>');
	assert.notEqual(dom.window.document.getElementById('settings').style.display, 'none');
	dom.window.close();
});

test('functional controls with an embedded premium upsell remain visible', () => {
	const dom = boot('<section id="orders"><button>Refund order</button><a href="https://vendor.test/pro">Premium reports</a></section>');
	assert.notEqual(dom.window.document.getElementById('orders').style.display, 'none');
	dom.window.close();
});

test('an explicitly promotional card is still hidden', () => {
	const dom = boot('<aside id="promo" class="promo-card">Upgrade to Pro now</aside>');
	assert.equal(dom.window.document.getElementById('promo').style.display, 'none');
	dom.window.close();
});

test('a promotional wrapper cannot conceal a protected child alert', () => {
	const dom = boot('<section id="wrapper" class="promo-banner">Upgrade to Pro today.<div id="alert" role="alert">Your site is at risk. Install the available patch now.</div></section>');
	const wrapper = dom.window.document.getElementById('wrapper');
	const alert = dom.window.document.getElementById('alert');
	assert.notEqual(wrapper.style.getPropertyValue('display'), 'none');
	assert.notEqual(alert.style.getPropertyValue('display'), 'none');
	assert.equal(wrapper.classList.contains('mpty-zen-suppressed'), false);
	dom.window.close();
});

test('a mixed promotional and operational WordPress warning remains visible', () => {
	const dom = boot('<div id="warning" class="notice notice-warning promo-banner">Upgrade to Pro today. Important: install the available patch now.</div>');
	const warning = dom.window.document.getElementById('warning');
	assert.notEqual(warning.style.getPropertyValue('display'), 'none');
	assert.equal(warning.getAttribute('aria-hidden'), null);
	dom.window.close();
});

test('a protected alert inserted into a suppressed wrapper restores the wrapper', async () => {
	const dom = boot('<section id="wrapper" class="promo-banner">Upgrade to Pro now</section>');
	const wrapper = dom.window.document.getElementById('wrapper');
	assert.equal(wrapper.style.getPropertyValue('display'), 'none');

	const alert = dom.window.document.createElement('div');
	alert.id = 'dynamic-alert';
	alert.className = 'notice vendor-status';
	alert.textContent = 'Security warning: vulnerability detected. Update required.';
	wrapper.appendChild(alert);

	assert.equal(await waitFor(dom, () => wrapper.style.getPropertyValue('display') !== 'none'), true);
	assert.equal(wrapper.classList.contains('mpty-zen-suppressed'), false);
	assert.notEqual(alert.style.getPropertyValue('display'), 'none');

	toggle(dom);
	assert.notEqual(wrapper.style.getPropertyValue('display'), 'none');
	toggle(dom);
	assert.notEqual(wrapper.style.getPropertyValue('display'), 'none');
	assert.notEqual(alert.style.getPropertyValue('display'), 'none');
	dom.window.close();
});

test('a group cannot borrow a promotion from a sibling to hide an ambiguous notice', () => {
	const dom = boot('<div class="notice-group"><div class="notice">Limited time offer. Upgrade to Pro!</div><div class="notice">Premium settings are available.</div></div>');
	const group = dom.window.document.querySelector('.notice-group');
	for (let cycle = 0; cycle < 2; cycle++) {
		assert.equal(group.style.display, '');
		assert.equal(group.firstElementChild.style.display, 'none');
		assert.equal(group.lastElementChild.closest('.mpty-zen-suppressed'), null);
		toggle(dom);
		assert.equal(group.firstElementChild.style.display, '');
		toggle(dom);
	}
	dom.window.close();
});

for (const [name, markup] of [
	['ambiguous notice', '<div class="notice">Premium settings are available.</div>'],
	['security notice past the first batch', '<div>' + '<div class="notice">Upgrade to Pro now.</div>'.repeat(45) + '<div class="notice">Security warning. Update required.</div></div>'],
	['error', '<div class="error">Import failed.</div>']
]) {
	test('a late ' + name + ' restores the suppressed ancestor before and after Resume', async () => {
		const dom = boot('<section class="promo-banner" aria-hidden="false" style="display:grid !important">Upgrade to Pro now.</section>');
		const wrapper = dom.window.document.querySelector('section');
		assert.equal(wrapper.style.display, 'none');
		wrapper.insertAdjacentHTML('beforeend', markup);
		assert.equal(await waitFor(dom, () => wrapper.style.display === 'grid'), true);
		const item = wrapper.querySelector('.notice:last-child,.error');
		toggle(dom);
		toggle(dom);
		assert.equal(item.closest('.mpty-zen-suppressed'), null);
		assert.equal(wrapper.getAttribute('aria-hidden'), 'false');
		assert.equal(wrapper.style.getPropertyPriority('display'), 'important');
		dom.window.close();
	});
}

test('a wrapper with more candidates than the inspection budget stays visible', () => {
	const items = '<div class="promo-card">Upgrade to Pro now.</div>'.repeat(41);
	const dom = boot('<section class="promo-banner">Upgrade to Pro now.' + items + '</section>');
	const group = dom.window.document.querySelector('section');
	assert.equal(group.style.display, '');
	assert.equal(group.querySelectorAll('.mpty-zen-suppressed').length, 41);
	dom.window.close();
});

test('a promotion with a native dismiss button can still be suppressed', () => {
	const dom = boot('<div class="notice is-dismissible">Upgrade to Pro now.<button class="notice-dismiss">Dismiss</button></div>');
	assert.equal(dom.window.document.querySelector('.notice').style.display, 'none');
	dom.window.close();
});

test('a dynamically inserted promotion is suppressed and faithfully restored', async () => {
	const dom = boot('');
	const promo = dom.window.document.createElement('div');
	promo.className = 'notice promo-banner';
	promo.textContent = 'Upgrade to Pro now';
	promo.style.setProperty('display', 'flex', 'important');
	dom.window.document.getElementById('wpbody-content').appendChild(promo);
	await new Promise((resolve) => dom.window.setTimeout(resolve, 10));
	assert.equal(promo.style.getPropertyValue('display'), 'none');
	toggle(dom);
	assert.equal(promo.style.getPropertyValue('display'), 'flex');
	assert.equal(promo.style.getPropertyPriority('display'), 'important');
	dom.window.close();
});

function assertRestored(element) {
	assert.equal(element.classList.contains('mpty-zen-suppressed'), false);
	assert.equal(element.style.display, 'flex');
	assert.equal(element.style.getPropertyPriority('display'), 'important');
	assert.equal(element.getAttribute('aria-hidden'), 'false');
	assert.equal(element.getAttribute('data-mpty-zen-reason'), 'original');
}

// jsdom drops !important from the serialized style after setProperty.
// Match the browser's CSSOM before cloning, without changing the priority.
function copySource(dom) {
	const source = dom.window.document.querySelector('.notice');
	assert.equal(source.style.display, 'none');
	assert.equal(source.style.getPropertyPriority('display'), 'important');
	source.setAttribute('style', source.style.cssText);
	return source;
}

for (const method of ['cloneNode', 'innerHTML']) {
	test(method + ' replacements restore alerts and still filter promotions', async () => {
		const dom = boot('<section><div class="notice" style="display:flex!important" aria-hidden="false" data-mpty-zen-reason="original">Upgrade to Pro now.</div></section>');
		const doc = dom.window.document;
		const source = copySource(dom);
		const box = doc.createElement('section');
		if (method === 'innerHTML') {
			box.innerHTML = source.outerHTML + source.outerHTML;
		} else {
			box.append(source.cloneNode(true), source.cloneNode(true));
		}
		const [alert, promotion] = box.children;
		alert.textContent = 'Payment failed.';
		alert.setAttribute('role', 'alert');
		source.replaceWith(box);
		await new Promise(resolve => dom.window.setTimeout(resolve, 10));
		assertRestored(alert);
		assert.equal(promotion.style.display, 'none');
		for (let cycle = 0; cycle < 2; cycle++) {
			toggle(dom);
			assertRestored(alert);
			assertRestored(promotion);
			toggle(dom);
			assertRestored(alert);
			assert.equal(promotion.style.display, 'none');
		}
		dom.window.close();
	});
}

test('a copy inserted before Pause restores even before observer delivery', () => {
	const dom = boot('<div class="notice">Upgrade to Pro now.</div>');
	const source = copySource(dom);
	const copy = source.cloneNode(true);
	copy.textContent = 'Review your account settings.';
	source.replaceWith(copy);
	toggle(dom);
	assert.equal(copy.style.display, '');
	assert.equal(copy.hasAttribute('aria-hidden'), false);
	assert.equal(copy.hasAttribute('data-mpty-zen-reason'), false);
	toggle(dom);
	assert.equal(copy.style.display, '');
	dom.window.close();
});

test('a delayed copy inserted while paused is visible without restarting filtering', async () => {
	const dom = boot('<div class="notice">Upgrade to Pro now.</div>');
	const source = copySource(dom);
	const copy = source.cloneNode(true);
	toggle(dom);
	copy.textContent = 'Payment failed.';
	source.after(copy);
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	assert.equal(copy.style.display, '');
	assert.equal(copy.hasAttribute('aria-hidden'), false);
	assert.equal(source.style.display, '');
	dom.window.close();
});

test('copied suppression respects original hiding, third-party changes and unrelated markup', async () => {
	const dom = boot('<div class="notice" style="display:none!important" aria-hidden="true">Upgrade to Pro now.</div>');
	const source = copySource(dom);
	const hidden = source.cloneNode(true);
	hidden.textContent = 'Payment failed.';
	const edited = hidden.cloneNode(true);
	edited.style.display = 'grid';
	edited.setAttribute('aria-hidden', 'false');
	edited.setAttribute('data-mpty-zen-reason', 'vendor');
	const vendorHidden = source.cloneNode(true);
	vendorHidden.style.setProperty('display', 'none');
	vendorHidden.removeAttribute('aria-hidden');
	const unrelated = dom.window.document.createElement('div');
	unrelated.innerHTML = '<div role="alert" class="notice mpty-zen-suppressed" style="display:none!important" aria-hidden="true" data-mpty-zen-reason="promotion">Payment failed.</div>';
	const original = unrelated.innerHTML;
	source.replaceWith(hidden, edited, vendorHidden, unrelated);
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	toggle(dom);
	assert.equal(hidden.style.display, 'none');
	assert.equal(hidden.style.getPropertyPriority('display'), 'important');
	assert.equal(hidden.getAttribute('aria-hidden'), 'true');
	assert.equal(hidden.hasAttribute('data-mpty-zen-reason'), false);
	assert.equal(edited.style.display, 'grid');
	assert.equal(edited.getAttribute('aria-hidden'), 'false');
	assert.equal(edited.getAttribute('data-mpty-zen-reason'), 'vendor');
	assert.equal(vendorHidden.style.display, 'none');
	assert.equal(vendorHidden.style.getPropertyPriority('display'), '');
	assert.equal(vendorHidden.hasAttribute('aria-hidden'), false);
	assert.equal(unrelated.innerHTML, original);
	dom.window.close();
});

for (const [name, change] of [
	['text and alert role', el => { el.textContent = 'Payment failed.'; el.setAttribute('role', 'alert'); }],
	['text alone', el => { el.textContent = 'Payment failed.'; }],
	['nested character data', el => { el.firstChild.firstChild.data = 'Payment failed.'; }],
	['ambiguous replacement', el => { el.textContent = 'Review your account settings.'; }],
	['alert role alone', el => el.setAttribute('role', 'alert')],
	['warning class', el => el.classList.add('notice-warning')],
	['replaced class list', el => { el.className = 'notice notice-error'; }],
	['nested warning class', el => el.firstChild.classList.add('notice-warning')],
	['removed promotional evidence', el => el.replaceChildren()],
	['text beyond the original cache prefix', el => el.append(' Payment failed.')]
]) {
	test('a reused promotion restores its original state on ' + name, async () => {
		const dom = boot('<div class="notice promo-banner" style="display:flex!important" aria-hidden="false" data-mpty-zen-reason="original"><p>Upgrade to Pro now. ' + 'Details. '.repeat(60) + '</p></div>');
		const el = dom.window.document.querySelector('.notice');
		assert.equal(el.style.display, 'none');
		change(el);
		await new Promise(resolve => dom.window.setTimeout(resolve, 10));
		assertRestored(el);
		for (let cycle = 0; cycle < 2; cycle++) {
			toggle(dom);
			assertRestored(el);
			toggle(dom);
			assertRestored(el);
		}
		dom.window.close();
	});
}

test('Resume sees a warning appended beyond character 500 while observation is paused', () => {
	const dom = boot('<div class="notice">Upgrade to Pro now. ' + 'Details. '.repeat(60) + '</div>');
	const el = dom.window.document.querySelector('.notice');
	assert.equal(el.style.display, 'none');
	toggle(dom);
	el.append(' Payment failed.');
	toggle(dom);
	assert.equal(el.style.display, '');
	assert.equal(el.hasAttribute('aria-hidden'), false);
	assert.equal(el.hasAttribute('data-mpty-zen-reason'), false);
	dom.window.close();
});

test('Pause can restore a class replacement before observer delivery', () => {
	const dom = boot('<div class="notice" style="display:grid">Upgrade to Pro now.</div>');
	const el = dom.window.document.querySelector('.notice');
	assert.equal(el.style.display, 'none');
	el.className = 'notice-error';
	toggle(dom);
	assert.equal(el.style.display, 'grid');
	assert.equal(el.hasAttribute('aria-hidden'), false);
	dom.window.close();
});

test('a late change during parsing survives the switch to the normal observer', async () => {
	const dom = bootDuringParse('<div class="notice">Upgrade to Pro now.</div>');
	const item = dom.window.document.querySelector('.notice');
	assert.equal(item.style.display, 'none');
	item.textContent = 'Payment failed.';
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	assert.equal(item.style.display, '');
	assert.equal(item.hasAttribute('aria-hidden'), false);
	assert.equal(dom.mptyZenObserverStats.maximumActive, 1);
	dom.window.close();
});

test('changing only image evidence invalidates an earlier promotion decision', async () => {
	const dom = boot('<div class="notice"><img src="https://example.test/image.png" alt="Black Friday offer"></div>');
	const item = dom.window.document.querySelector('.notice');
	assert.equal(item.style.display, 'none');
	item.firstChild.alt = 'Account details';
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	assert.equal(item.style.display, '');
	toggle(dom);
	toggle(dom);
	assert.equal(item.style.display, '');
	dom.window.close();
});

test('a warning outside the insertion root is restored without filtering new content there', async () => {
	const dom = boot('');
	const doc = dom.window.document;
	doc.body.insertAdjacentHTML('beforeend', '<div class="notice">Upgrade to Pro now.</div>');
	const item = doc.body.lastElementChild;
	toggle(dom);
	toggle(dom);
	assert.equal(item.style.display, 'none');
	item.textContent = 'Payment failed.';
	doc.body.insertAdjacentHTML('beforeend', '<div class="notice">Upgrade to Pro now.</div>');
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	assert.equal(item.style.display, '');
	assert.equal(doc.body.lastElementChild.style.display, '');
	dom.window.close();
});

test('detaching and reusing a group cannot strand a hidden child', async () => {
	const dom = boot('<section><div class="notice">Upgrade to Pro now.</div></section>');
	const group = dom.window.document.querySelector('section');
	const el = group.firstElementChild;
	assert.equal(el.style.display, 'none');
	group.remove();
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	el.textContent = 'Payment failed.';
	dom.window.document.getElementById('wpbody-content').appendChild(group);
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	assert.equal(el.style.display, '');
	assert.equal(el.hasAttribute('aria-hidden'), false);
	dom.window.close();
});

test('a burst of edits rechecks one hidden notice once without rescanning unrelated UI', async () => {
	const dom = boot('<div class="notice">Upgrade to Pro now.</div><aside>Settings</aside>');
	const doc = dom.window.document;
	const el = doc.querySelector('.notice');
	const aside = doc.querySelector('aside');
	await new Promise(resolve => dom.window.setTimeout(resolve, 10));
	const original = dom.window.MPTYZenClassifier.classify;
	let calls = 0;
	dom.window.MPTYZenClassifier.classify = (...args) => {
		calls++;
		return original(...args);
	};
	for (let i = 0; i < 100; i++) {
		el.firstChild.data = 'Upgrade to Pro now. ' + i;
		aside.classList.toggle('open');
		aside.firstChild.data = 'Settings ' + i;
	}
	await new Promise(resolve => dom.window.setTimeout(resolve, 20));
	assert.equal(calls, 1);
	assert.equal(el.style.display, 'none');
	el.firstChild.data = 'Payment failed.';
	await new Promise(resolve => dom.window.setTimeout(resolve, 20));
	assert.equal(calls, 2);
	assert.equal(el.style.display, '');
	dom.window.close();
});

test('a large burst of dynamic nodes is processed across bounded batches', async () => {
	const dom = boot('');
	const root = dom.window.document.getElementById('wpbody-content');
	let siblingChecks = 0;
	for (let index = 0; index < 85; index++) {
		const promo = dom.window.document.createElement('div');
		promo.contains = function (other) {
			if (other.parentElement === root) {
				siblingChecks++;
			}
			return dom.window.Node.prototype.contains.call(this, other);
		};
		promo.className = 'notice promo-banner';
		promo.textContent = 'Upgrade to Pro now ' + index;
		root.appendChild(promo);
	}
	assert.equal(await waitFor(dom, () => root.querySelectorAll('.mpty-zen-suppressed').length === 85), true);
	assert.equal(root.querySelectorAll('.mpty-zen-suppressed').length, 85);
	assert.equal(siblingChecks, 0);
	dom.window.close();
});
