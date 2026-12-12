<?php
/**
 * Disposable WordPress activation and settings smoke coverage.
 *
 * @package MPTYZen
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}

if ( ! function_exists( 'is_plugin_active' ) ) {
	require_once ABSPATH . 'wp-admin/includes/plugin.php';
}

/**
 * Fail a disposable compatibility run with a clear reason.
 *
 * @param bool   $condition Expected condition.
 * @param string $message   Failure reason.
 * @return void
 * @throws RuntimeException When the smoke expectation is not met.
 */
function mpty_zen_smoke_assert( $condition, $message ) {
	if ( ! $condition ) {
		throw new RuntimeException( esc_html( $message ) );
	}
}

global $wp_version, $wpdb;
mpty_zen_smoke_assert( defined( 'MPTY_ZEN_EXPECTED_WP' ), 'Expected WordPress version was not configured.' );
mpty_zen_smoke_assert( defined( 'MPTY_ZEN_EXPECTED_PHP' ), 'Expected PHP version was not configured.' );
mpty_zen_smoke_assert( 0 === strpos( $wp_version, MPTY_ZEN_EXPECTED_WP ), 'Unexpected WordPress compatibility version.' );
mpty_zen_smoke_assert( 0 === strpos( PHP_VERSION, MPTY_ZEN_EXPECTED_PHP ), 'Unexpected PHP compatibility version.' );
mpty_zen_smoke_assert( WP_DEBUG, 'Compatibility checks require WP_DEBUG.' );
$zen_plugin = 'zen-by-mpty/zen-by-mpty.php';
$zen_root   = WP_PLUGIN_DIR . '/zen-by-mpty';
$phase      = $args[0] ?? '';
$defaults   = array_fill_keys( array( 'enabled', 'hide_promotional_notices', 'hide_review_nags', 'hide_promotional_ui' ), 1 );
$expected   = array_merge( $defaults, array( 'hide_promotional_notices' => 0 ) );
$log_path   = WP_CONTENT_DIR . '/debug.log';
$log_offset = WP_CONTENT_DIR . '/zen-activation-offset';

mpty_zen_smoke_assert( '' === $wpdb->last_error, 'Database error during bootstrap.' );
if ( in_array( $phase, array( 'absent', 'removed', 'activate', 'reactivate' ), true ) ) {
	mpty_zen_smoke_assert( ! is_plugin_active( $zen_plugin ), 'Zen must start inactive.' );
	mpty_zen_smoke_assert( ! isset( get_site_option( 'active_sitewide_plugins', array() )[ $zen_plugin ] ), 'Zen is network active.' );
	mpty_zen_smoke_assert( ! defined( 'MPTY_ZEN_VERSION' ) && ! class_exists( 'MPTY_Zen', false ), 'Zen was already loaded.' );
}

if ( in_array( $phase, array( 'absent', 'removed', 'activate', 'settings' ), true ) ) {
	mpty_zen_smoke_assert( null === get_option( 'mpty_zen_settings', null ), 'Unexpected Zen settings before the first save.' );
}
if ( in_array( $phase, array( 'absent', 'removed' ), true ) ) {
	mpty_zen_smoke_assert( ! file_exists( $zen_root ) && ! is_link( $zen_root ), 'Zen is already present on disk.' );
	echo 'Zen ' . esc_html( $phase ) . ' on disk, in loaded and active plugins and in settings.' . PHP_EOL;
	return;
}

// Compare the entire installed tree with the validated package and source.
$expected_files = json_decode( file_get_contents( ABSPATH . 'zen-package/files.json' ), true );
$actual_files   = array();
foreach ( new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $zen_root, FilesystemIterator::SKIP_DOTS ) ) as $entry ) {
	mpty_zen_smoke_assert( $entry->isFile() && ! $entry->isLink(), 'Unexpected installed entry.' );
	$relative                  = substr( $entry->getPathname(), strlen( $zen_root ) + 1 );
	$actual_files[ $relative ] = hash_file( 'sha256', $entry->getPathname() );
}
ksort( $actual_files );
ksort( $expected_files );
mpty_zen_smoke_assert( $actual_files === $expected_files, 'Installed files differ from the validated Zen package.' );

if ( 'activate' === $phase || 'reactivate' === $phase ) {
	if ( 'reactivate' === $phase ) {
		$retained = get_option( 'mpty_zen_settings' );
		mpty_zen_smoke_assert( $expected === $retained, 'Deactivation changed settings.' );
	}
	mpty_zen_smoke_assert( WP_DEBUG_LOG && ini_get( 'error_log' ) === $log_path, 'Isolated debug logging is unavailable.' );
	$offset = file_exists( $log_path ) ? filesize( $log_path ) : 0;
	mpty_zen_smoke_assert( false !== file_put_contents( $log_offset, (string) $offset ), 'Cannot record log position.' );
	wp_set_current_user( 1 );
	$diagnostics = array();
	set_error_handler(
		static function ( $severity, $message ) use ( &$diagnostics ) {
			$diagnostics[] = $severity . ': ' . $message;
			return false;
		},
		E_ALL
	);
	ob_start();
	try {
		$result = activate_plugin( $zen_plugin );
	} finally {
		$output = ob_get_clean();
		restore_error_handler();
	}
	mpty_zen_smoke_assert( empty( $diagnostics ), 'Activation diagnostics: ' . implode( ' | ', $diagnostics ) );
	if ( is_wp_error( $result ) ) {
		throw new RuntimeException( esc_html( $result->get_error_message() ) );
	}
	mpty_zen_smoke_assert( '' === $output, 'Zen produced unexpected activation output.' );
	mpty_zen_smoke_assert( is_plugin_active( $zen_plugin ), 'Zen failed to activate.' );
	mpty_zen_smoke_assert( '' === $wpdb->last_error, 'Database error during activation.' );
	echo 'Zen ' . esc_html( $phase ) . ' passed from inactive with verified files, no output or PHP diagnostics.' . PHP_EOL;
	return;
}

mpty_zen_smoke_assert( in_array( $phase, array( 'settings', 'persisted' ), true ), 'Unknown test phase.' );
mpty_zen_smoke_assert( is_file( $log_offset ), 'Activation checkpoint missing.' );
$offset   = (int) file_get_contents( $log_offset );
$log_size = file_exists( $log_path ) ? filesize( $log_path ) : 0;
mpty_zen_smoke_assert( $offset === $log_size, 'New debug log entries during activation or the next request.' );
wp_delete_file( $log_offset );
mpty_zen_smoke_assert( is_plugin_active( $zen_plugin ), 'Zen activation did not persist.' );
mpty_zen_smoke_assert( class_exists( 'MPTY_Zen' ), 'Zen controller is unavailable after activation.' );
mpty_zen_smoke_assert( '0.7.3' === MPTY_ZEN_VERSION, 'Unexpected Zen runtime version.' );

wp_set_current_user( 1 );
$zen = MPTY_Zen::instance();
if ( 'persisted' === $phase ) {
	mpty_zen_smoke_assert( $expected === $zen->get_settings(), 'Reactivation changed settings.' );
	echo 'Zen settings persisted through reload, deactivation and reactivation.' . PHP_EOL;
	return;
}
mpty_zen_smoke_assert( $defaults === $zen->get_settings(), 'Unexpected Zen defaults.' );

$saved = $zen->sanitize_settings(
	array(
		'enabled'                   => 1,
		'hide_promotional_notices' => 0,
		'hide_review_nags'          => 1,
		'hide_promotional_ui'       => 1,
		'unexpected'                => 'discard',
	)
);
update_option( 'mpty_zen_settings', $saved, false );
$stored = get_option( 'mpty_zen_settings' );
mpty_zen_smoke_assert( is_array( $stored ), 'Zen settings were not stored as an array.' );
mpty_zen_smoke_assert( ! isset( $stored['unexpected'] ), 'Zen retained an unknown setting.' );
mpty_zen_smoke_assert( 0 === $stored['hide_promotional_notices'], 'Zen did not preserve the normalized setting.' );

$zen->enqueue_admin_assets( 'index.php' );
mpty_zen_smoke_assert( wp_script_is( 'mpty-zen-classifier', 'enqueued' ), 'Classifier script was not enqueued in wp-admin.' );
mpty_zen_smoke_assert( wp_script_is( 'mpty-zen-admin', 'enqueued' ), 'Admin integration script was not enqueued in wp-admin.' );

ob_start();
$zen->render_settings_page();
$settings_html = ob_get_clean();
mpty_zen_smoke_assert( is_string( $settings_html ) && false !== strpos( $settings_html, 'mpty-zen-toggle-reveal' ), 'Settings page did not render.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'Other MPTY tools' ), 'MPTY tools section did not render inside Zen settings.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'Loop by MPTY' ), 'Loop did not render inside the MPTY tools section.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'https://mptyprojects.com/docs/zen/' ), 'Zen User Guide link did not render.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'mpty-ui__quiet-link-icon' ), 'Zen User Guide icon did not render.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'M12 5v15 M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Z' ), 'Zen User Guide icon did not use the shared open-book glyph.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'wp-header-end' ), 'WordPress notice anchor did not render.' );
mpty_zen_smoke_assert( strpos( $settings_html, 'wp-header-end' ) > strpos( $settings_html, '</header>' ), 'WordPress notice anchor must remain outside the product header.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'mpty-ui__panel' ), 'MPTY settings panels did not render.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'mpty-zen-status' ), 'Zen status did not render.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'mpty-ui__product-icon' ), 'Zen product icon did not render.' );
mpty_zen_smoke_assert( false !== strpos( $settings_html, 'mpty-ui__product-icon-box' ), 'Zen product icon box did not render.' );

fwrite( STDOUT, 'Zen compatibility smoke test passed.' . PHP_EOL );
