<?php
/**
 * Plugin Name:       WY Find My Legislator
 * Plugin URI:        __HOME_URL__
 * Description:       Lets visitors look up their Wyoming House and Senate legislators by address. Add the "WY Find My Legislator" block, or paste the shortcode [find_my_legislator] (in a page builder such as Beaver Builder or Elementor, into its Shortcode or HTML element). Set site-wide defaults under Settings → WY Find My Legislator, or per placement: title="…", intro="…", button="…", collapsible="on", collapsed="off", contact="on", profile="off", profile-text="…", locate="on", suggest="off", accent="#262262", match-site="off". Click "View details" for full instructions.
 * Version:           1.5.0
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
// Can also be overridden in wp-config.php with define( 'WYFML_WIDGET_URL', '...' );
if ( ! defined( 'WYFML_WIDGET_URL' ) ) {
	define( 'WYFML_WIDGET_URL', '__WIDGET_URL__' );
}
define( 'WYFML_VERSION', '1.5.0' );
define( 'WYFML_SLUG', 'wy-find-my-legislator' );
define( 'WYFML_HOME', '__HOME_URL__' );
define( 'WYFML_OPTION', 'wyfml_settings' );
define( 'WYFML_PREVIOUS_OPTION', 'fml_settings' );

/**
 * On activation, picks up settings saved under the earlier option name, if any.
 */
function wyfml_activate() {
	$previous = get_option( WYFML_PREVIOUS_OPTION );
	if ( false === get_option( WYFML_OPTION ) && is_array( $previous ) ) {
		add_option( WYFML_OPTION, $previous );
	}
}
register_activation_hook( __FILE__, 'wyfml_activate' );

/*
 * ---------------------------------------------------------------------------
 * Site-wide defaults (Settings → WY Find My Legislator)
 * ---------------------------------------------------------------------------
 */

/**
 * The widget's own defaults, used until the site saves its settings.
 *
 * @return array
 */
function wyfml_builtin_defaults() {
	return array(
		'title'      => 'Find your Wyoming legislators',
		'intro'      => 'Enter your home address to see who represents you in the Wyoming House and Senate.',
		'button'      => 'Find my legislators',
		'collapsible' => false,
		'collapsed'   => true,
		'profile'     => true,
		'profile_text' => 'View wyoleg.gov profile',
		'contact'     => false,
		'locate'     => false,
		'suggest'    => true,
		'accent'     => '',
		'match_site' => true,
	);
}

/**
 * This site's defaults.
 *
 * @return array
 */
function wyfml_settings() {
	$saved = get_option( WYFML_OPTION, array() );
	return array_merge( wyfml_builtin_defaults(), is_array( $saved ) ? $saved : array() );
}

/**
 * This site's defaults, as the widget's data- attributes.
 *
 * @return array
 */
function wyfml_default_attributes() {
	$s     = wyfml_settings();
	$attrs = array(
		'title'      => $s['title'],
		'intro'      => $s['intro'],
		'button'     => '' !== $s['button'] ? $s['button'] : wyfml_builtin_defaults()['button'],
		'collapsible' => $s['collapsible'] ? 'on' : 'off',
		'collapsed'   => $s['collapsed'] ? 'on' : 'off',
		'profile'     => $s['profile'] ? 'on' : 'off',
		'profile-text' => '' !== $s['profile_text'] ? $s['profile_text'] : wyfml_builtin_defaults()['profile_text'],
		'contact'     => $s['contact'] ? 'on' : 'off',
		'locate'     => $s['locate'] ? 'on' : 'off',
		'suggest'    => $s['suggest'] ? 'on' : 'off',
		'match-site' => $s['match_site'] ? 'on' : 'off',
	);
	if ( '' !== $s['accent'] ) {
		$attrs['accent'] = $s['accent'];
	}
	return $attrs;
}

/**
 * Outputs the placeholder the widget draws itself into, and loads the widget script once per page.
 *
 * Starts from the site-wide defaults; settings on the shortcode override them.
 * Every shortcode setting is passed to the widget as a data- attribute, so new
 * widget options work without updating this plugin. A bare word such as
 * [find_my_legislator locate] means "on".
 *
 * @param array $atts Shortcode settings.
 * @return string
 */
function wyfml_render( $atts = array() ) {
	$atts = is_array( $atts ) ? $atts : array();

	wp_enqueue_script(
		'find-my-legislator', // shared handle, so the script never loads twice
		WYFML_WIDGET_URL,
		array(),
		null, // no ?ver= so the hosted script always serves its latest version
		array(
			'in_footer' => true,
			'strategy'  => 'async',
		)
	);

	$settings = wyfml_default_attributes();
	foreach ( $atts as $key => $value ) {
		if ( is_int( $key ) ) { // bare word, e.g. [find_my_legislator locate]
			$key   = $value;
			$value = 'on';
		}
		$key = strtolower( preg_replace( '/[^a-z0-9-]/i', '', str_replace( '_', '-', (string) $key ) ) );
		if ( '' !== $key ) {
			$settings[ $key ] = (string) $value;
		}
	}

	$data = '';
	foreach ( $settings as $key => $value ) {
		$data .= sprintf( ' data-%s="%s"', $key, esc_attr( $value ) );
	}
	return '<div data-wy-find-my-legislator' . $data . '></div>';
}
add_shortcode( 'find_my_legislator', 'wyfml_render' );

/**
 * The "WY Find My Legislator" block, for the block editor.
 */
function wyfml_register_block() {
	$block = register_block_type(
		__DIR__,
		array(
			'render_callback' => 'wyfml_render_block',
		)
	);

	// Also draws blocks saved under the earlier name find-my-legislator/lookup,
	// hidden from the block list.
	$registry = WP_Block_Type_Registry::get_instance();
	if ( $block && ! $registry->is_registered( 'find-my-legislator/lookup' ) ) {
		register_block_type(
			'find-my-legislator/lookup',
			array(
				'title'                 => $block->title,
				'category'              => $block->category,
				'icon'                  => $block->icon,
				'attributes'            => $block->attributes,
				'supports'              => array_merge( (array) $block->supports, array( 'inserter' => false ) ),
				'editor_script'         => generate_block_asset_handle( 'wy-find-my-legislator/lookup', 'editorScript' ),
				'render_callback'       => 'wyfml_render_block',
			)
		);
	}
}
add_action( 'init', 'wyfml_register_block' );

/**
 * Draws a block on the page.
 *
 * @param array $attributes The block's settings.
 * @return string
 */
function wyfml_render_block( $attributes ) {
	// Only pass settings this block changes; everything else uses the site's defaults.
	$settings = array();
	if ( ! empty( $attributes['title'] ) ) {
		$settings['title'] = $attributes['title'];
	}
	if ( ! empty( $attributes['intro'] ) ) {
		$settings['intro'] = $attributes['intro'];
	}
	if ( ! empty( $attributes['button'] ) ) {
		$settings['button'] = $attributes['button'];
	}
	if ( ! empty( $attributes['profileText'] ) ) {
		$settings['profile-text'] = $attributes['profileText'];
	}
	foreach ( array( 'locate', 'suggest', 'collapsible', 'collapsed', 'profile', 'contact' ) as $name ) {
		$mode = isset( $attributes[ $name . 'Mode' ] ) ? $attributes[ $name . 'Mode' ] : '';
		if ( 'on' === $mode || 'off' === $mode ) {
			$settings[ $name ] = $mode;
		}
	}
	// Blocks saved by version 1.3 used on/off switches.
	if ( ! isset( $settings['locate'] ) && ! empty( $attributes['locate'] ) ) {
		$settings['locate'] = 'on';
	}
	if ( ! isset( $settings['suggest'] ) && isset( $attributes['suggest'] ) && false === $attributes['suggest'] ) {
		$settings['suggest'] = 'off';
	}
	$inner = wyfml_render( $settings );
	return '<div ' . get_block_wrapper_attributes() . '>' . $inner . '</div>';
}

/**
 * Gives the block editor this site's defaults, for its preview and labels.
 */
function wyfml_block_editor_defaults() {
	$handle = generate_block_asset_handle( 'wy-find-my-legislator/lookup', 'editorScript' );
	wp_add_inline_script( $handle, 'window.wyfmlDefaults = ' . wp_json_encode( wyfml_settings() ) . ';', 'before' );
}
add_action( 'enqueue_block_editor_assets', 'wyfml_block_editor_defaults' );

/**
 * Saves the settings form, keeping only valid values.
 *
 * @param array $input Submitted values.
 * @return array
 */
function wyfml_sanitize_settings( $input ) {
	$input  = is_array( $input ) ? $input : array();
	$accent = isset( $input['accent'] ) ? sanitize_hex_color( trim( $input['accent'] ) ) : '';
	return array(
		'title'      => isset( $input['title'] ) ? sanitize_text_field( $input['title'] ) : '',
		'intro'      => isset( $input['intro'] ) ? sanitize_text_field( $input['intro'] ) : '',
		'button'     => isset( $input['button'] ) ? sanitize_text_field( $input['button'] ) : '',
		'collapsible' => ! empty( $input['collapsible'] ),
		'collapsed'   => ! empty( $input['collapsed'] ),
		'profile'     => ! empty( $input['profile'] ),
		'profile_text' => isset( $input['profile_text'] ) ? sanitize_text_field( $input['profile_text'] ) : '',
		'contact'     => ! empty( $input['contact'] ),
		'locate'     => ! empty( $input['locate'] ),
		'suggest'    => ! empty( $input['suggest'] ),
		'accent'     => $accent ? $accent : '',
		'match_site' => ! empty( $input['match_site'] ),
	);
}

/**
 * Registers the settings and adds Settings → WY Find My Legislator.
 */
function wyfml_register_settings() {
	register_setting(
		'wyfml',
		WYFML_OPTION,
		array(
			'type'              => 'array',
			'sanitize_callback' => 'wyfml_sanitize_settings',
			'default'           => wyfml_builtin_defaults(),
		)
	);
}
add_action( 'admin_init', 'wyfml_register_settings' );

/**
 * Adds the settings page to the Settings menu.
 */
function wyfml_add_settings_page() {
	$hook = add_options_page( 'WY Find My Legislator', 'WY Find My Legislator', 'manage_options', WYFML_SLUG, 'wyfml_settings_page' );
	add_action(
		'admin_enqueue_scripts',
		function ( $current ) use ( $hook ) {
			if ( $current === $hook ) {
				add_thickbox(); // for the "How to use" popup
				wp_enqueue_style( 'wp-color-picker' );
				wp_enqueue_script( 'wp-color-picker' );
				wp_add_inline_script( 'wp-color-picker', 'jQuery(function($){$(".wyfml-color").wpColorPicker();});' );
				// "Start collapsed" only applies when "Collapsible" is checked, and the
				// link text only when the profile link is. Disabled fields aren't
				// submitted, so they're enabled again just before saving.
				wp_add_inline_script(
					'wp-color-picker',
					'jQuery(function($){function dep(on,field,box){on=$(on);field=$(field);box=$(box);function u(){var y=on.prop("checked");field.prop("disabled",!y);box.css("opacity",y?1:.5);}on.on("change",u);u();$("form").on("submit",function(){field.prop("disabled",false);});}dep("#wyfml-collapsible","#wyfml-collapsed",$("#wyfml-collapsed").closest("label"));dep("#wyfml-profile","#wyfml-profile-text","#wyfml-profile-text-row");});'
				);
			}
		}
	);
}
add_action( 'admin_menu', 'wyfml_add_settings_page' );

/**
 * The settings page.
 */
function wyfml_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$s       = wyfml_settings();
	$builtin = wyfml_builtin_defaults();
	$name    = function ( $key ) {
		return esc_attr( WYFML_OPTION . '[' . $key . ']' );
	};
	?>
	<div class="wrap">
		<h1>WY Find My Legislator</h1>
		<p>These settings apply to every WY Find My Legislator lookup on this site. A single page can still use different settings in its shortcode or block. See <?php echo wyfml_details_link( 'How to use' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built with escaping ?>.</p>
		<form method="post" action="options.php">
			<?php settings_fields( 'wyfml' ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="wyfml-title">Heading</label></th>
					<td>
						<input name="<?php echo $name( 'title' ); // phpcs:ignore ?>" id="wyfml-title" type="text" class="regular-text" value="<?php echo esc_attr( $s['title'] ); ?>">
						<p class="description">Leave empty to show no heading. Standard: <?php echo esc_html( $builtin['title'] ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="wyfml-intro">Intro sentence</label></th>
					<td>
						<input name="<?php echo $name( 'intro' ); // phpcs:ignore ?>" id="wyfml-intro" type="text" class="large-text" value="<?php echo esc_attr( $s['intro'] ); ?>">
						<p class="description">Shown under the heading. Leave empty to show none. Standard: <?php echo esc_html( $builtin['intro'] ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="wyfml-button">Button text</label></th>
					<td>
						<input name="<?php echo $name( 'button' ); // phpcs:ignore ?>" id="wyfml-button" type="text" class="regular-text" value="<?php echo esc_attr( $s['button'] ); ?>">
						<p class="description">Leave empty to use the standard text: <?php echo esc_html( $builtin['button'] ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row">Options</th>
					<td>
						<fieldset>
							<label><input name="<?php echo $name( 'collapsible' ); // phpcs:ignore ?>" id="wyfml-collapsible" type="checkbox" value="1" <?php checked( $s['collapsible'] ); ?>> Collapsible: the heading and intro become a bar with a + that opens and closes the lookup</label><br>
							<label style="margin-left:1.8em"><input name="<?php echo $name( 'collapsed' ); // phpcs:ignore ?>" id="wyfml-collapsed" type="checkbox" value="1" <?php checked( $s['collapsed'] ); ?>> Start collapsed (otherwise it starts open)</label><br>
							<label><input name="<?php echo $name( 'suggest' ); // phpcs:ignore ?>" type="checkbox" value="1" <?php checked( $s['suggest'] ); ?>> Suggest addresses while visitors type</label><br>
							<label><input name="<?php echo $name( 'locate' ); // phpcs:ignore ?>" type="checkbox" value="1" <?php checked( $s['locate'] ); ?>> Show "Use my current location", so visitors can use their device's location instead of typing an address</label><br>
							<label><input name="<?php echo $name( 'match_site' ); // phpcs:ignore ?>" type="checkbox" value="1" <?php checked( $s['match_site'] ); ?>> Make the button match this site's buttons</label>
						</fieldset>
					</td>
				</tr>
				<tr>
					<th scope="row">Legislator details</th>
					<td>
						<fieldset>
							<label><input name="<?php echo $name( 'contact' ); // phpcs:ignore ?>" type="checkbox" value="1" <?php checked( $s['contact'] ); ?>> Show each legislator's official email address and phone number</label>
							<p class="description" style="margin:0 0 .6em 1.8em">The email opens the visitor's email app. On phones, the number can be tapped to call.</p>
							<label><input name="<?php echo $name( 'profile' ); // phpcs:ignore ?>" id="wyfml-profile" type="checkbox" value="1" <?php checked( $s['profile'] ); ?>> Link to each legislator's wyoleg.gov profile (opens in a new tab)</label>
							<div id="wyfml-profile-text-row" style="margin:.4em 0 0 1.8em">
								<label for="wyfml-profile-text">Link text</label><br>
								<input name="<?php echo $name( 'profile_text' ); // phpcs:ignore ?>" id="wyfml-profile-text" type="text" class="regular-text" value="<?php echo esc_attr( $s['profile_text'] ); ?>">
								<p class="description">Leave empty to use: <?php echo esc_html( $builtin['profile_text'] ); ?></p>
							</div>
						</fieldset>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="wyfml-accent">Link color</label></th>
					<td>
						<input name="<?php echo $name( 'accent' ); // phpcs:ignore ?>" id="wyfml-accent" type="text" class="wyfml-color" value="<?php echo esc_attr( $s['accent'] ); ?>">
						<p class="description">Leave empty to use the color of this site's buttons. Also sets the button color on pages with no other buttons.</p>
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>

		<h2>Preview</h2>
		<p>How the lookup looks with the saved settings. On your pages, its button copies your site's button style.</p>
		<div style="max-width:720px;background:#fff;padding:16px;border:1px solid #c3c4c7">
			<?php echo wyfml_render( array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in wyfml_render ?>
		</div>
	</div>
	<?php
}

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
function wyfml_details_sections() {
	$description = <<<'HTML'
<p>Visitors type their home address and see their Wyoming House and Senate legislators, with photos and links to their official wyoleg.gov profiles. Add it to as many pages as you like.</p>
<p>Legislator information comes from the Wyoming Legislature and updates daily, including when a new legislature takes office. District boundaries are the official US Census Bureau maps. The button automatically copies the style of the buttons already on your site.</p>
<h3>Adding it to a page</h3>
<ul>
<li><strong>Page builders</strong> (Beaver Builder, Elementor, Divi and others): add the builder's <strong>Shortcode</strong> element, or its <strong>HTML</strong> or <strong>Code</strong> element, and paste <code>[find_my_legislator]</code> into it. Some builders show it blank while you edit; it appears on the published page.</li>
<li><strong>Classic Editor:</strong> type <code>[find_my_legislator]</code> on its own line.</li>
<li><strong>Block editor:</strong> click <strong>+</strong>, search for <strong>legislator</strong>, and add the <strong>WY Find My Legislator</strong> block. Its settings are in the panel on the right.</li>
</ul>
<h3>Customizing it</h3>
<p><strong>For the whole site:</strong> go to <strong>Settings &rarr; WY Find My Legislator</strong> to set the heading, intro sentence, button text, collapsible layout, legislator contact details, link color, and whether to show address suggestions and "Use my current location". Every lookup on the site uses these.</p>
<p><strong>For one page:</strong> add settings inside the shortcode's brackets. They override the site settings for that placement. Leave out any you don't need.</p>
<ul>
<li><code>title="Who represents you?"</code> replaces the heading. <code>title=""</code> hides it.</li>
<li><code>intro="Type your address below."</code> replaces the sentence under the heading.</li>
<li><code>button="Search"</code> changes the search button's text.</li>
<li><code>collapsible="on"</code> turns the heading and intro into a bar with a + that opens and closes the lookup. It starts closed; add <code>collapsed="off"</code> to start it open. Good for sidebars and long pages.</li>
<li><code>locate="on"</code> adds a "Use my current location" link, so visitors can look up their legislators from their device's location. <code>locate="off"</code> removes it.</li>
<li><code>contact="on"</code> shows each legislator's official email address and phone number. Off by default. The email opens the visitor's email app; on phones, the number can be tapped to call.</li>
<li><code>profile="off"</code> hides the "View wyoleg.gov profile" link.</li>
<li><code>profile-text="Read more"</code> changes that link's text.</li>
<li><code>suggest="off"</code> turns off the address suggestions that appear while visitors type. <code>suggest="on"</code> turns them on.</li>
<li><code>accent="#262262"</code> sets the link color, using a color code. It also sets the button color on pages with no other buttons.</li>
<li><code>match-site="off"</code> stops the button from copying your site's button style.</li>
</ul>
<p>In the block editor, the same settings are in the block's side panel.</p>
<p>For example: <code>[find_my_legislator title="Who represents you?" locate="on"]</code></p>
<p>Use straight quotation marks ("), not curly ones. Curly quotes can sneak in when you paste from Word or an email.</p>
HTML;

	$installation = <<<'HTML'
<ol>
<li>Go to <strong>Plugins &rarr; Add New Plugin</strong> and click <strong>Upload Plugin</strong>.</li>
<li>Choose the <code>wy-find-my-legislator-…zip</code> file and click <strong>Install Now</strong>.</li>
<li>Click <strong>Activate Plugin</strong>.</li>
</ol>
<p>To update, upload the new zip the same way and choose <strong>Replace current with uploaded</strong>. Pages already using the lookup keep working.</p>
<p>The lookup only works on websites approved to use it. To add another website, email <a href="mailto:__CONTACT_EMAIL__">__CONTACT_EMAIL__</a>.</p>
HTML;

	$faq = <<<'HTML'
<h4>The page shows the text [find_my_legislator] instead of the lookup.</h4>
<p>The plugin isn't active. Go to <strong>Plugins &rarr; Installed Plugins</strong> and click <strong>Activate</strong> under WY Find My Legislator. Also check the spelling: underscores and square brackets.</p>
<h4>The lookup is blank while I'm editing the page.</h4>
<p>That's normal. Preview the page, or view it after publishing.</p>
<h4>There's too much space above or below it.</h4>
<p>The lookup adds no space around itself. The space comes from the element or block it's in: lower that element's top and bottom margin or padding in your editor's spacing settings.</p>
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
<h4>1.5.0</h4>
<ul><li>Show legislators' official email and phone number (<code>contact="on"</code>, off by default).</li><li>Hide the wyoleg.gov profile link (<code>profile="off"</code>) or change its text (<code>profile-text="…"</code>).</li></ul>
<h4>1.4.1</h4>
<ul><li>Instructions now cover any page builder (such as Beaver Builder, Elementor or Divi), using its Shortcode, HTML or Code element.</li></ul>
<h4>1.4.0</h4>
<ul><li>Site-wide defaults under <strong>Settings &rarr; WY Find My Legislator</strong>, with a preview.</li><li>Change the search button's text (<code>button="…"</code>).</li><li>A collapsible layout that opens with a + (<code>collapsible="on"</code>), starting closed or open (<code>collapsed="off"</code>).</li><li>Block settings can now follow the site defaults or turn an option on or off for one block.</li></ul>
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
function wyfml_plugins_api( $result, $action, $args ) {
	if ( 'plugin_information' !== $action || ! is_object( $args ) || empty( $args->slug ) || WYFML_SLUG !== $args->slug ) {
		return $result;
	}
	return (object) array(
		'name'          => 'WY Find My Legislator',
		'slug'          => WYFML_SLUG,
		'version'       => WYFML_VERSION,
		'author'        => '<a href="https://tommusselman.com">Tom Musselman</a>',
		'homepage'      => WYFML_HOME,
		'requires'      => '5.8',
		'requires_php'  => '7.4',
		'tested'        => '6.9',
		'last_updated'  => '2026-12-14',
		'sections'      => wyfml_details_sections(),
		'download_link' => '',
		'banners'       => array(),
	);
}
add_filter( 'plugins_api', 'wyfml_plugins_api', 20, 3 );

/**
 * Link that opens the details popup.
 *
 * @param string $label Link text.
 * @return string
 */
function wyfml_details_link( $label ) {
	$url = self_admin_url( 'plugin-install.php?tab=plugin-information&plugin=' . WYFML_SLUG . '&TB_iframe=true&width=772&height=700' );
	return sprintf(
		'<a href="%s" class="thickbox open-plugin-details-modal" aria-label="%s" data-title="%s">%s</a>',
		esc_url( $url ),
		esc_attr( 'More information about WY Find My Legislator' ),
		esc_attr( 'WY Find My Legislator' ),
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
function wyfml_row_meta( $links, $file ) {
	if ( plugin_basename( __FILE__ ) === $file ) {
		$links[] = wyfml_details_link( 'View details' );
	}
	return $links;
}
add_filter( 'plugin_row_meta', 'wyfml_row_meta', 10, 2 );

/**
 * "How to use" next to Deactivate.
 *
 * @param array $links Action links.
 * @return array
 */
function wyfml_action_links( $links ) {
	array_unshift(
		$links,
		sprintf( '<a href="%s">Settings</a>', esc_url( admin_url( 'options-general.php?page=' . WYFML_SLUG ) ) ),
		wyfml_details_link( 'How to use' )
	);
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'wyfml_action_links' );
