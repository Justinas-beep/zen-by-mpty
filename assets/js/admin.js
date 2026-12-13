(function () {
	'use strict';

	const boot = window.MPTYZen || {};
	const classifier = window.MPTYZenClassifier;
	const settings = boot.settings || {};
	const revealKey = boot.revealKey || 'mpty_zen_reveal_v1';
	const hiddenClass = 'mpty-zen-suppressed';
	// A page-scoped marker survives cloning and HTML round trips without
	// retaining detached notices or claiming other plugins' hidden markup.
	const restoreAttribute = 'data-mpty-zen-restore-' + Math.random().toString(36).slice(2);
	let hasSnapshots = false;
	const MAX_TEXT = 7000;
	const MAX_NODES_PER_BATCH = 40;
	const previouslySuppressed = new WeakSet();
	const pausedNotices = new WeakSet();
	const suppressedState = new Map();
	const pendingChecks = new Set();
	const pendingNodes = new Set();
	let batchScheduled = false;
	let observer = null;

	const protectedNoticeSelectors = [
		'.notice-error',
		'.notice-warning',
		'.update-nag',
		'.maintenance-nag',
		'[role="alert"]',
		'.plugin-update-tr'
	].join(',');

	const neverHideSelectors = [
		'#wpadminbar',
		'#adminmenu',
		'#adminmenuback',
		'#adminmenuwrap',
		'#screen-meta',
		'#screen-meta-links',
		'.error',
		protectedNoticeSelectors,
		'.plugin-card',
		'.media-modal',
		'.components-modal__frame',
		'[role="dialog"]'
	].join(',');

	const protectedDescendantSelectors = [
		protectedNoticeSelectors,
		'.error',
		'.notice',
		'.updated',
		'.wp-list-table',
		'.tablenav',
		'#posts-filter',
		'#bulk-action-selector-top',
		'form[action="options.php"]',
		'.media-modal',
		'.components-modal__frame',
		'[role="dialog"]'
	].join(',');

	function candidateSelector() {
		return [
			'.notice',
			'.updated',
			'[class*="notice" i]',
			'[class*="nag" i]',
			'[class*="promo" i]',
			'[class*="upsell" i]',
			'[class*="marketing" i]',
			'[class*="advert" i]',
			'[class*="offer" i]',
			'[class*="banner" i]',
			'[id*="promo" i]',
			'[id*="banner" i]',
			'#dashboard-widgets .postbox'
		].join(',');
	}

	function normalizeText(value) {
		return String(value || '')
			.replace(/[\u200B-\u200D\uFEFF]/g, '')
			.replace(/\s+/g, ' ')
			.trim();
	}

	function readSessionValue(key, fallback) {
		try {
			const value = sessionStorage.getItem(key);
			return value === null ? fallback : value;
		} catch (error) {
			return fallback;
		}
	}

	function writeSessionValue(key, value) {
		try {
			sessionStorage.setItem(key, value);
		} catch (error) {
			// Storage can be unavailable in hardened/private browser contexts.
		}
	}

	function removeSessionValue(key) {
		try {
			sessionStorage.removeItem(key);
		} catch (error) {
			// Storage can be unavailable in hardened/private browser contexts.
		}
	}

	function isRevealEnabled() {
		return readSessionValue(revealKey, '0') === '1';
	}

	function isNeverHide(element) {
		if (!element || element.nodeType !== 1) {
			return true;
		}

		if (element.matches && element.matches(neverHideSelectors)) {
			return true;
		}

		if (element.closest && element.closest('#wpadminbar,#adminmenuwrap,#screen-meta')) {
			return true;
		}

		// Only known external notices can regain eligibility inside Zen's own UI.
		const wrapper = element.closest('.mpty-zen-wrap');
		if (wrapper && !previouslySuppressed.has(element) &&
			!(element.parentElement === wrapper && pausedNotices.has(element))) {
			return true;
		}

		return hasProtectedDescendant(element);
	}

	function hasProtectedDescendant(element) {
		// Independent notices must be judged separately from their wrapper.
		if (element.querySelector(protectedDescendantSelectors)) {
			return true;
		}

		const candidates = element.querySelectorAll(candidateSelector());
		// If we cannot check every candidate within the budget, keep the wrapper.
		if (candidates.length > MAX_NODES_PER_BATCH) {
			return true;
		}
		for (const descendant of candidates) {
			if (isOperationalCandidate(descendant)) {
				return true;
			}
		}
		return false;
	}

	function isExternalUrl(value) {
		if (!/^https?:\/\//i.test(value)) {
			return false;
		}

		try {
			return new URL(value, document.baseURI).origin !== window.location.origin;
		} catch (error) {
			return false;
		}
	}

	function collectLinks(element) {
		const output = [];
		if (!element.querySelectorAll) {
			return output;
		}

		for (const node of element.querySelectorAll('a[href],button,input[type="button"],input[type="submit"]')) {
			if (output.length >= 12) {
				break;
			}

			const href = (node.getAttribute && node.getAttribute('href')) || '';
			output.push({
				href: href,
				label: normalizeText(node.textContent || node.value || (node.getAttribute && node.getAttribute('aria-label'))),
				meta: normalizeText([
					node.id || '',
					typeof node.className === 'string' ? node.className : '',
					node.getAttribute && node.getAttribute('name'),
					node.getAttribute && node.getAttribute('data-action'),
					node.getAttribute && node.getAttribute('aria-label')
				].join(' ')).toLowerCase(),
				external: isExternalUrl(href)
			});
		}

		return output;
	}

	function collectImages(element) {
		const output = [];
		if (!element.querySelectorAll) {
			return output;
		}

		for (const node of element.querySelectorAll('img[src]')) {
			if (output.length >= 8) {
				break;
			}

			const src = node.getAttribute('src') || '';
			output.push({
				src: src,
				alt: normalizeText(node.getAttribute('alt') || ''),
				width: Number(node.getAttribute('width')) || Number(node.naturalWidth) || 0,
				height: Number(node.getAttribute('height')) || Number(node.naturalHeight) || 0,
				external: isExternalUrl(src)
			});
		}

		return output;
	}

	function makeFeatures(element) {
		const text = normalizeText(element.textContent || '');
		const attr = normalizeText([
			element.id || '',
			typeof element.className === 'string' ? element.className : '',
			element.getAttribute && element.getAttribute('data-plugin'),
			element.getAttribute && element.getAttribute('data-slug'),
			element.getAttribute && element.getAttribute('aria-label')
		].join(' ')).toLowerCase();
		// Read current evidence even after Pause, when mutations were not observed.
		return {
			text: text,
			attr: attr,
			links: collectLinks(element),
			images: collectImages(element),
			isNotice: Boolean(element.matches && element.matches('.notice,.updated,[class*="notice" i],[class*="nag" i]')),
			isDashboardWidget: Boolean(element.matches && element.matches('#dashboard-widgets .postbox,.postbox')),
			isCoreError: Boolean(element.matches && element.matches('.notice-error,.error,[role="alert"]')),
			isWarning: Boolean(element.matches && element.matches('.notice-warning,.update-nag,.maintenance-nag')),
			hasDismiss: Boolean(element.querySelector && element.querySelector('.notice-dismiss,[class*="dismiss" i],[aria-label*="dismiss" i],[aria-label*="close" i]'))
		};
	}

	function classifyElement(element) {
		if (!classifier || typeof classifier.classify !== 'function' || isNeverHide(element)) {
			return null;
		}

		const features = makeFeatures(element);
		if (features.text.length > MAX_TEXT) {
			return null;
		}

		if (
			features.text.length < 6 &&
			!features.links.length &&
			!features.images.length &&
			!/(?:promo|promotion|upsell|upgrade|advert|offer|marketing|premium|banner|review|rating)/i.test(features.attr)
		) {
			return null;
		}

		return classifier.classify(features, settings);
	}

	function isOperationalCandidate(element) {
		if (!classifier || typeof classifier.classify !== 'function' || !element || element.nodeType !== 1) {
			return false;
		}
		if (element.matches && element.matches(protectedNoticeSelectors)) {
			return true;
		}
		if (!element.matches || !element.matches(candidateSelector())) {
			return false;
		}

		const features = makeFeatures(element);
		if (features.text.length > MAX_TEXT) {
			return false;
		}
		const result = classifier.classify(features, settings);
		return result.decision === 'keep' && result.classification === 'OPERATIONAL';
	}

	function suppress(element, result) {
		if (
			!element ||
			!element.classList ||
			suppressedState.has(element) ||
			element.classList.contains(hiddenClass) ||
			(element.parentElement && element.parentElement.closest('.' + hiddenClass))
		) {
			return;
		}

		previouslySuppressed.add(element);
		element.classList.add(hiddenClass);
		const snapshot = {
			display: element.style.getPropertyValue('display'),
			displayPriority: element.style.getPropertyPriority('display'),
			ariaHidden: element.getAttribute('aria-hidden'),
			reason: element.getAttribute('data-mpty-zen-reason'),
			appliedReason: result.reason
		};
		suppressedState.set(element, { className: element.getAttribute('class'), snapshot });
		element.setAttribute(restoreAttribute, JSON.stringify(snapshot));
		hasSnapshots = true;
		element.setAttribute('data-mpty-zen-reason', result.reason);
		element.setAttribute('aria-hidden', 'true');
		element.style.setProperty('display', 'none', 'important');
	}

	function maybeHide(element) {
		if (suppressedState.has(element) || isRevealEnabled()) {
			return;
		}

		const result = classifyElement(element);
		if (result && result.decision === 'suppress') {
			suppress(element, result);
		}
	}

	function restoreAttributeValue(element, name, applied, original) {
		if (element.getAttribute(name) === applied) {
			if (original === null) {
				element.removeAttribute(name);
			} else {
				element.setAttribute(name, original);
			}
		}
	}

	function restoreElement(element, state = suppressedState.get(element).snapshot) {
		suppressedState.delete(element);
		pendingChecks.delete(element);
		element.removeAttribute(restoreAttribute);
		element.classList.remove(hiddenClass);
		// Respect subsequent changes by the notice owner, field by field.
		if (element.style.display === 'none' && element.style.getPropertyPriority('display') === 'important') {
			element.style.setProperty('display', state.display, state.displayPriority);
		}
		restoreAttributeValue(element, 'aria-hidden', 'true', state.ariaHidden);
		restoreAttributeValue(element, 'data-mpty-zen-reason', state.appliedReason, state.reason);
	}

	function restoreCopy(element) {
		if (suppressedState.has(element)) {
			return;
		}
		let state;
		try {
			state = JSON.parse(element.getAttribute(restoreAttribute));
		} catch {
			return;
		}
		if (state && typeof state.display === 'string' && ['', 'important'].includes(state.displayPriority) &&
			(state.ariaHidden === null || typeof state.ariaHidden === 'string') &&
			(state.reason === null || typeof state.reason === 'string') && typeof state.appliedReason === 'string') {
			previouslySuppressed.add(element);
			restoreElement(element, state);
		}
	}

	function restoreCopies(root) {
		if (!hasSnapshots) {
			return;
		}
		if (root.nodeType === 1 && root.hasAttribute(restoreAttribute)) {
			restoreCopy(root);
		}
		if (root.firstElementChild) {
			for (const copy of root.querySelectorAll('[' + restoreAttribute + ']')) {
				restoreCopy(copy);
			}
		}
	}

	function recheck(element) {
		const result = element.isConnected && element.classList.contains(hiddenClass) &&
			element.matches(candidateSelector()) && classifyElement(element);
		if (!result || result.decision !== 'suppress') {
			restoreElement(element);
		}
	}

	function scan(scope) {
		if (!scope || !scope.querySelectorAll) {
			return;
		}

		const selector = candidateSelector();
		if (scope.nodeType === 1 && scope.matches && scope.matches(selector)) {
			maybeHide(scope);
		}
		for (const element of scope.querySelectorAll(selector)) {
			maybeHide(element);
		}
	}

	function processNode(node) {
		if (!node || node.nodeType !== 1) {
			return;
		}
		if (node.closest && node.closest('#wpadminbar,#adminmenuwrap,#screen-meta')) {
			return;
		}

		scan(node);
	}

	function scheduleBatch(deferToNextTask) {
		if (batchScheduled) {
			return;
		}

		batchScheduled = true;
		const callback = function () {
			batchScheduled = false;
			let remaining = MAX_NODES_PER_BATCH;
			for (const element of pendingChecks) {
				pendingChecks.delete(element);
				recheck(element);
				if (--remaining === 0) {
					break;
				}
			}
			for (const node of pendingNodes) {
				if (!remaining) {
					break;
				}
				pendingNodes.delete(node);
				if (node.isConnected && !hasPendingAncestor(node)) {
					processNode(node);
				}
				if (--remaining === 0) {
					break;
				}
			}
			if ((pendingChecks.size || pendingNodes.size) && !isRevealEnabled()) {
				scheduleBatch(true);
			}
		};

		if (deferToNextTask) {
			window.setTimeout(callback, 0);
		} else if (typeof window.queueMicrotask === 'function') {
			window.queueMicrotask(callback);
		} else {
			Promise.resolve().then(callback);
		}
	}

	function hasPendingAncestor(node) {
		for (let parent = node.parentElement; parent; parent = parent.parentElement) {
			if (pendingNodes.has(parent)) {
				return true;
			}
		}
		return false;
	}

	function queueNode(node) {
		if (pendingNodes.has(node) || hasPendingAncestor(node)) {
			return;
		}

		pendingNodes.add(node);
		scheduleBatch();
	}

	function restorePage() {
		for (const element of suppressedState.keys()) {
			restoreElement(element);
		}
	}

	function stopSuppression() {
		if (observer) {
			observer.disconnect();
		}
		pendingNodes.clear();
		pendingChecks.clear();
		restorePage();
		restoreCopies(document);
		// A copy created earlier can still be inserted while paused.
		if (observer && hasSnapshots) {
			observer.observe(document.body, { childList: true, subtree: true });
		}
	}

	function checkMutation(mutation) {
		const target = mutation.target;
		const state = suppressedState.get(target);
		// Ignore Zen's own marker write. Other mutations in this delivery still count.
		if (state && mutation.attributeName === 'class' && state.className === target.getAttribute('class')) {
			return;
		}
		for (let element = target; element; element = element.parentElement) {
			if (suppressedState.has(element)) {
				pendingChecks.add(element);
			}
		}
		// Release detached nodes and reassess moved groups against their new context.
		for (const removed of mutation.removedNodes) {
			if (removed.nodeType !== 1) {
				continue;
			}
			if (suppressedState.has(removed)) {
				pendingChecks.add(removed);
			}
			for (const child of removed.querySelectorAll('.' + hiddenClass)) {
				if (suppressedState.has(child)) {
					pendingChecks.add(child);
				}
			}
		}
	}

	function observe(root, deepProcessing) {
		if (observer) {
			observer.disconnect();
		}

		observer = new MutationObserver(function (mutations) {
			const paused = isRevealEnabled();

			for (const mutation of mutations) {
				if (!paused && suppressedState.size) {
					checkMutation(mutation);
				}
				for (const node of mutation.addedNodes) {
					if (!node || node.nodeType !== 1) {
						continue;
					}

					restoreCopies(node);
					if (paused || (deepProcessing && !root.contains(mutation.target))) {
						continue;
					}
					if (deepProcessing) {
						queueNode(node);
					} else if (node.matches && node.matches(candidateSelector())) {
						maybeHide(node);
					}
				}
			}
			if (pendingChecks.size) {
				scheduleBatch();
			}
		});

		// Startup can suppress notices outside wpbody-content. Watch those for
		// restoration too, but keep insertion scans inside the original root.
		observer.observe(deepProcessing ? document.body : root, {
			childList: true,
			subtree: true,
			characterData: true,
			attributeFilter: [
				'class', 'role', 'id', 'aria-label', 'data-plugin', 'data-slug', 'data-action',
				'name', 'type', 'value', 'href', 'src', 'alt', 'width', 'height', 'action'
			]
		});
	}

	function startSuppression() {
		if (!settings.enabled || isRevealEnabled()) {
			return;
		}

		// The parser observer may have pending records when it is replaced.
		restoreCopies(document);
		for (const element of suppressedState.keys()) {
			recheck(element);
		}
		scan(document);
		observe(document.getElementById('wpbody-content') || document.body, true);
	}

	function updateRevealControls() {
		const button = document.getElementById('mpty-zen-toggle-reveal');
		const help = document.getElementById('mpty-zen-reveal-help');
		const status = document.getElementById('mpty-zen-status');
		const pausePanel = document.getElementById('mpty-zen-pause-panel');
		const revealed = isRevealEnabled();
		const strings = boot.strings || {};

		if (status) {
			status.classList.toggle('mpty-ui__badge--good', Boolean(settings.enabled && !revealed));
			status.classList.toggle('mpty-ui__badge--attention', Boolean(settings.enabled && revealed));
			status.textContent = settings.enabled
				? (revealed ? (strings.paused || 'Paused') : (strings.active || 'Active'))
				: (strings.inactive || 'Inactive');
		}

		if (pausePanel) {
			pausePanel.classList.toggle('mpty-ui__panel--attention', Boolean(settings.enabled && revealed));
			pausePanel.classList.toggle('mpty-ui__panel--inactive', !settings.enabled);
		}

		if (button) {
			button.setAttribute('aria-pressed', revealed ? 'true' : 'false');
			button.textContent = revealed ? (strings.resume || 'Resume Zen') : (strings.pause || 'Pause Zen');
		}

		if (help) {
			help.textContent = settings.enabled
				? (revealed ? (strings.pausedHelp || 'Zen is paused. Promotional content is currently visible.') : (strings.activeHelp || 'Pause Zen to see everything plugins are displaying.'))
				: (strings.inactiveHelp || 'Enable Zen and save your settings to begin hiding promotional clutter.');
		}
	}

	function bindSettingsControls() {
		updateRevealControls();

		const revealButton = document.getElementById('mpty-zen-toggle-reveal');
		if (revealButton) {
			revealButton.addEventListener('click', function () {
				if (isRevealEnabled()) {
					removeSessionValue(revealKey);
					startSuppression();
				} else {
					writeSessionValue(revealKey, '1');
					stopSuppression();
				}
				updateRevealControls();
			});
		}

	}

	function enableDiagnostics() {
		if (!boot.debug || !classifier) {
			return;
		}

		window.MPTYZenDiagnostics = Object.freeze({
			inspect: function (element) {
				const result = classifyElement(element);
				if (!result) {
					return null;
				}

				return {
					classification: result.classification,
					decision: result.decision,
					confidence: result.confidence,
					scores: Object.assign({}, result.scores),
					signals: result.signals.slice()
				};
			}
		});
	}

	function init() {
		bindSettingsControls();
		enableDiagnostics();

		if (settings.enabled && boot.isSettingsPage && isRevealEnabled()) {
			// Capture identity before WordPress relocates notices into the settings
			// wrapper. Resume will classify their current content in its usual scan.
			const content = document.getElementById('wpbody-content');
			for (const notice of content ? content.children : []) {
				if (notice.matches('div.notice, div.updated') && !notice.matches('.inline, .below-h2')) {
					pausedNotices.add(notice);
				}
			}
		}

		if (!settings.enabled || isRevealEnabled()) {
			stopSuppression();
			return;
		}

		startSuppression();
	}

	if (settings.enabled && !isRevealEnabled()) {
		// While the document is parsing, inspect only direct semantic candidates.
		// Full candidate discovery begins once wp-admin has finished building its DOM.
		observe(document.documentElement, false);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init, { once: true });
	} else {
		init();
	}
}());
