<?php
/**
 * Plugin Name:       Find My Legislator
 * Plugin URI:        __HOME_URL__
 * Description:       Lets visitors look up their Wyoming House and Senate legislators by address. Add the "Find My Legislator" block, or type the shortcode [find_my_legislator] (in Beaver Builder, put it in an HTML module). Options: title="…", intro="…", locate="on" (adds "Use my current location"), suggest="off" (no address suggestions), accent="#262262", match-site="off". Click "View details" for full instructions.
 * Version:           1.3.0
 * Requires at least: 5.8
 * Requires PHP:      7.4
 * Author:            Tom Musselman
 * Author URI:        https://tommusselman.com
 * License:           GPL-2.0-or-later
 * Update URI:        false
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Where the widget is hosted, and who to contact. Filled in when the zip is built by
// `npm run package-plugin -- <worker URL> <contact email>`.
// Can also be overridden in wp-config.php with define( 'FML_WIDGET_URL', '...' );
if ( ! defined( 'FML_WIDGET_URL' ) ) {
	define( 'FML_WIDGET_URL', '__WIDGET_URL__' );
}
define( 'FML_VERSION', '1.3.0' );
define( 'FML_SLUG', 'find-my-legislator' );
define( 'FML_HOME', '__HOME_URL__' );

/**
 * Outputs the placeholder the widget draws itself into, and loads the widget script once per page.
 *
 * Every shortcode setting is passed to the widget as a data- attribute, so new
 * widget options (title, intro, accent, match-site, locate, ...) work without
 * updating this plugin. A bare word such as [find_my_legislator locate] means "on".
 *
 * @param array $atts Shortcode settings.
 * @return string
 */
function fml_render( $atts = array() ) {
	$atts = is_array( $atts ) ? $atts : array();

	wp_enqueue_script(
		'find-my-legislator',
		FML_WIDGET_URL,
		array(),
		null, // no ?ver= so the hosted script always serves its latest version
		array(
			'in_footer' => true,
			'strategy'  => 'async',
		)
	);

	$data = '';
	foreach ( $atts as $key => $value ) {
		if ( is_int( $key ) ) { // bare word, e.g. [find_my_legislator locate]
			$key   = $value;
			$value = 'on';
		}
		$key = strtolower( preg_replace( '/[^a-z0-9-]/i', '', str_replace( '_', '-', (string) $key ) ) );
		if ( '' === $key ) {
			continue;
		}
		$data .= sprintf( ' data-%s="%s"', $key, esc_attr( $value ) );
	}
	return '<div data-find-my-legislator' . $data . '></div>';
}
add_shortcode( 'find_my_legislator', 'fml_render' );

/**
 * The "Find My Legislator" block, for the block editor.
 */
function fml_register_block() {
	register_block_type(
		__DIR__,
		array(
			'render_callback' => function ( $attributes ) {
				// Only pass settings the editor filled in; empty fields mean "use the default".
				$settings = array();
				if ( ! empty( $attributes['title'] ) ) {
					$settings['title'] = $attributes['title'];
				}
				if ( ! empty( $attributes['intro'] ) ) {
					$settings['intro'] = $attributes['intro'];
				}
				if ( ! empty( $attributes['locate'] ) ) {
					$settings['locate'] = 'on';
				}
				if ( isset( $attributes['suggest'] ) && ! $attributes['suggest'] ) {
					$settings['suggest'] = 'off';
				}
				$inner = fml_render( $settings );
				return '<div ' . get_block_wrapper_attributes() . '>' . $inner . '</div>';
			},
		)
	);
}
add_action( 'init', 'fml_register_block' );

/*
 * ---------------------------------------------------------------------------
 * "View details" on the Plugins screen
 *
 * WordPress only shows a details popup for plugins from wordpress.org. These
 * filters supply the details for this plugin instead, so site editors can read
 * how to use and customize it without leaving WordPress.
 * ---------------------------------------------------------------------------
 */

/**
 * The details popup's tabs. Kept to the HTML tags WordPress allows there.
 *
 * @return array
 */
function fml_details_sections() {
	$description = <<<'HTML'
<p>Visitors type their home address and see their Wyoming House and Senate legislators, with photos and links to their official wyoleg.gov profiles. Add it to as many pages as you like.</p>
<p>Legislator information comes from the Wyoming Legislature and updates daily, including when a new legislature takes office. District boundaries are the official US Census Bureau maps. The button automatically copies the style of the buttons already on your site.</p>
<h3>Adding it to a page</h3>
<ul>
<li><strong>Beaver Builder:</strong> drag an <strong>HTML</strong> module onto the page and type <code>[find_my_legislator]</code> in it. It may look blank inside the Beaver Builder editor; it appears on the published page.</li>
<li><strong>Classic Editor:</strong> type <code>[find_my_legislator]</code> on its own line.</li>
<li><strong>Block editor:</strong> click <strong>+</strong>, search for <strong>legislator</strong>, and add the <strong>Find My Legislator</strong> block. Its settings are in the panel on the right.</li>
</ul>
<h3>Customizing it</h3>
<p>Add settings inside the shortcode's brackets. Leave out any you don't need.</p>
<ul>
<li><code>title="Who represents you?"</code> replaces the heading. <code>title=""</code> hides it.</li>
<li><code>intro="Type your address below."</code> replaces the sentence under the heading.</li>
<li><code>locate="on"</code> adds a "Use my current location" link, so visitors can look up their legislators from their device's location. Off by default.</li>
<li><code>suggest="off"</code> turns off the address suggestions that appear while visitors type.</li>
<li><code>accent="#262262"</code> sets the link color, using a color code. It also sets the button color on pages with no other buttons.</li>
<li><code>match-site="off"</code> stops the button from copying your site's button style.</li>
</ul>
<p>For example: <code>[find_my_legislator title="Who represents you?" locate="on"]</code></p>
<p>Use straight quotation marks ("), not curly ones. Curly quotes can sneak in when you paste from Word or an email.</p>
HTML;

	$installation = <<<'HTML'
<ol>
<li>Go to <strong>Plugins &rarr; Add New Plugin</strong> and click <strong>Upload Plugin</strong>.</li>
<li>Choose <code>find-my-legislator.zip</code> and click <strong>Install Now</strong>.</li>
<li>Click <strong>Activate Plugin</strong>.</li>
</ol>
<p>To update, upload the new zip the same way and choose <strong>Replace current with uploaded</strong>. Pages already using the lookup keep working.</p>
<p>The lookup only works on websites approved to use it. To add another website, email <a href="mailto:__CONTACT_EMAIL__">__CONTACT_EMAIL__</a>.</p>
HTML;

	$faq = <<<'HTML'
<h4>The page shows the text [find_my_legislator] instead of the lookup.</h4>
<p>The plugin isn't active. Go to <strong>Plugins &rarr; Installed Plugins</strong> and click <strong>Activate</strong> under Find My Legislator. Also check the spelling: underscores and square brackets.</p>
<h4>The lookup is blank in the Beaver Builder editor.</h4>
<p>That's normal. Preview the page, or view it after publishing.</p>
<h4>There's too much space above or below it.</h4>
<p>The lookup adds no space around itself. In Beaver Builder, open the module's <strong>Advanced</strong> tab and lower its top and bottom <strong>Margins</strong>.</p>
<h4>A visitor's address isn't found.</h4>
<p>It needs a full Wyoming street address with the house number and town, such as <code>200 W 24th St, Cheyenne</code>.</p>
<h4>Is "Use my current location" accurate?</h4>
<p>On phones, usually. Laptops often only know their location roughly; when that happens the lookup warns the visitor that the result may not be right. Legislators are based on where someone lives, so it also reminds visitors who aren't at home to enter their home address.</p>
<h4>What happens to the addresses people type?</h4>
<p>They're sent to Google to find their location. The lookup doesn't save addresses or device locations.</p>
<h4>Who do I contact for help?</h4>
<p>Email <a href="mailto:__CONTACT_EMAIL__">__CONTACT_EMAIL__</a>. More examples are on the <a href="__HOME_URL__">demo page</a>.</p>
HTML;

	$changelog = <<<'HTML'
<h4>1.3.0</h4>
<ul><li>Address suggestions while typing (turn off with <code>suggest="off"</code>), and an &times; to clear the address box.</li></ul>
<h4>1.2.0</h4>
<ul><li>Added this details popup, with instructions and customization options.</li></ul>
<h4>1.1.0</h4>
<ul><li>Added the "Use my current location" option (<code>locate="on"</code>).</li><li>Every shortcode setting now passes through to the lookup, so new options work without a plugin update.</li></ul>
<h4>1.0.0</h4>
<ul><li>First release: block and shortcode.</li></ul>
HTML;

	return array(
		'description'  => $description,
		'installation' => $installation,
		'faq'          => $faq,
		'changelog'    => $changelog,
	);
}

/**
 * Answers WordPress's request for this plugin's details.
 *
 * @param false|object|array $result Default result.
 * @param string             $action The type of information being requested.
 * @param object             $args   Request arguments, including the plugin slug.
 * @return false|object|array
 */
function fml_plugins_api( $result, $action, $args ) {
	if ( 'plugin_information' !== $action || ! is_object( $args ) || empty( $args->slug ) || FML_SLUG !== $args->slug ) {
		return $result;
	}
	return (object) array(
		'name'          => 'Find My Legislator',
		'slug'          => FML_SLUG,
		'version'       => FML_VERSION,
		'author'        => '<a href="https://tommusselman.com">Tom Musselman</a>',
		'homepage'      => FML_HOME,
		'requires'      => '5.8',
		'requires_php'  => '7.4',
		'tested'        => '6.9',
		'last_updated'  => '2026-12-06',
		'sections'      => fml_details_sections(),
		'download_link' => '',
		'banners'       => array(),
	);
}
add_filter( 'plugins_api', 'fml_plugins_api', 20, 3 );

/**
 * Link that opens the details popup.
 *
 * @param string $label Link text.
 * @return string
 */
function fml_details_link( $label ) {
	$url = self_admin_url( 'plugin-install.php?tab=plugin-information&plugin=' . FML_SLUG . '&TB_iframe=true&width=772&height=700' );
	return sprintf(
		'<a href="%s" class="thickbox open-plugin-details-modal" aria-label="%s" data-title="%s">%s</a>',
		esc_url( $url ),
		esc_attr( 'More information about Find My Legislator' ),
		esc_attr( 'Find My Legislator' ),
		esc_html( $label )
	);
}

/**
 * "View details" under the plugin's description.
 *
 * @param array  $links Links shown under the description.
 * @param string $file  The plugin these links belong to.
 * @return array
 */
function fml_row_meta( $links, $file ) {
	if ( plugin_basename( __FILE__ ) === $file ) {
		$links[] = fml_details_link( 'View details' );
	}
	return $links;
}
add_filter( 'plugin_row_meta', 'fml_row_meta', 10, 2 );

/**
 * "How to use" next to Deactivate.
 *
 * @param array $links Action links.
 * @return array
 */
function fml_action_links( $links ) {
	array_unshift( $links, fml_details_link( 'How to use' ) );
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'fml_action_links' );
