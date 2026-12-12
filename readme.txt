=== Zen by MPTY ===
Contributors: mptyprojects
Tags: admin, notices, cleanup, productivity, dashboard
Requires at least: 6.4
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.7.3
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A quieter WordPress admin with less promotional clutter and fewer distractions.

== Description ==

Zen by MPTY makes WordPress admin quieter by conservatively hiding promotional notices, review requests, upgrade offers, sales banners and other non-essential marketing content.

Zen uses conservative local classification designed to leave operational, security, update, compatibility and error information visible. If Zen is unsure about an item, it leaves it visible.

Zen only changes what is shown in WordPress admin. It does not delete another plugin's notices, settings, database records or other data.

Zen runs locally in WordPress admin. It does not modify the public-facing website, make remote requests, collect analytics or send telemetry.

Zen is licensed under GPLv2 or later. The complete GNU GPL version 2 text is included in the plugin's `LICENSE` file.

Highlights:

* Keeps important operational, security, update, compatibility and error information visible.
* Leaves an item visible when classification is uncertain.
* Lets administrators pause filtering temporarily and then resume it without changing saved settings.
* Restores the original display and accessibility state when content is shown again.
* Runs locally without remote requests, analytics or telemetry.

== Installation ==

1. Install and activate Zen by MPTY.
2. Zen starts working immediately with conservative defaults.
3. To change what Zen hides, go to Settings > Zen by MPTY.

== Frequently Asked Questions ==

= What does Zen hide? =

Zen targets promotional notices, review and rating requests, upgrade offers, sales banners, cross-promotions, upsells and similar promotional content in WordPress admin.

= What does Zen keep visible? =

Zen is designed to keep important operational notices visible, including security, update, compatibility and error information.

= What happens if Zen is unsure? =

The item stays visible. Zen favors safety over hiding more content.

= Does Zen delete notices or data from other plugins? =

No. Zen only changes presentation in WordPress admin. Deactivating Zen returns the admin interface to its normal behavior.

= Does Zen affect the public website? =

No. Zen does not load frontend scripts or styles and does not modify theme output.

= Does Zen send data to MPTY Projects? =

No. Zen works locally and makes no remote requests.

== Screenshots ==

1. Choose which promotional content Zen hides while keeping your WordPress settings available.
2. Pause Zen to show hidden promotions temporarily, then resume without changing your saved settings.

== Changelog ==

= 0.7.3 =
* Keeps separate notices visible when they share a container with a promotion, including notices added after the page loads.
* Reduces repeated checks when many notices appear at once.

= 0.7.2 =
* Aligns the settings header with the approved MPTY product identity.
* Keeps notice filtering, Pause/Resume and saved settings unchanged.

= 0.7.1 =
* Initial WordPress.org release.
* Conservatively filters promotional notices, review requests, upgrade offers and sales banners.
* Keeps important operational notices and uncertain content visible.
* Includes session-only Pause and Resume controls with original display and accessibility-state restoration.
* Runs locally without remote requests, analytics or telemetry.

== Upgrade Notice ==

= 0.7.3 =
Fixes a case where hiding a promotion could also hide an important notice in the same group.

= 0.7.2 =
Updated product branding. Notice filtering and Pause/Resume behavior are unchanged.

= 0.7.1 =
Initial WordPress.org release of Zen by MPTY.
