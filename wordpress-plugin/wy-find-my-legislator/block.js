// Editor side of the "WY Find My Legislator" block. Plain JavaScript, so no build step.
// In the editor it shows a preview box; the real widget appears on the published page.
// Settings left alone follow the site's defaults (Settings → WY Find My Legislator).
( function ( blocks, element, blockEditor, components ) {
	var el = element.createElement;
	var useBlockProps = blockEditor.useBlockProps;
	var InspectorControls = blockEditor.InspectorControls;
	var PanelBody = components.PanelBody;
	var TextControl = components.TextControl;
	var TextareaControl = components.TextareaControl;
	var SelectControl = components.SelectControl;

	// The site's defaults, provided by the plugin (see wyfml_block_editor_defaults).
	var site = window.wyfmlDefaults || {
		title: 'Find your Wyoming legislators',
		intro: 'Enter your home address to see who represents you in the Wyoming House and Senate.',
		locate: false,
		button: 'Find my legislators',
		suggest: true,
		collapsible: false,
		collapsed: true,
		contact: false,
		profile: true,
		profile_text: 'View wyoleg.gov profile',
	};

	// "" = follow the site setting, "on", or "off". Blocks saved by version 1.3
	// stored on/off switches in `locate` and `suggest` instead.
	function mode( a, name ) {
		if ( a[ name + 'Mode' ] ) return a[ name + 'Mode' ];
		if ( name === 'locate' && a.locate ) return 'on';
		if ( name === 'suggest' && a.suggest === false ) return 'off';
		return '';
	}
	function choice( label, help, name, props ) {
		return el( SelectControl, {
			label: label,
			help: help,
			value: mode( props.attributes, name ),
			options: [
				{ label: 'Site setting (' + ( site[ name ] ? 'on' : 'off' ) + ')', value: '' },
				{ label: 'On', value: 'on' },
				{ label: 'Off', value: 'off' },
			],
			onChange: function ( v ) {
				var change = {};
				change[ name + 'Mode' ] = v;
				if ( name === 'locate' || name === 'suggest' ) change[ name ] = name === 'suggest'; // clear the 1.3 switch
				props.setAttributes( change );
			},
		} );
	}

	// Whether an option is on for this block, after applying the site setting.
	function on( a, name ) {
		return ( mode( a, name ) || ( site[ name ] ? 'on' : 'off' ) ) === 'on';
	}

	var settings = {
		edit: function ( props ) {
			var a = props.attributes;
			var title = a.title || site.title;
			var intro = a.intro || site.intro;
			var accent = site.accent || '#1f4e79';
			return el(
				'div',
				useBlockProps( {
					style: { border: '1px dashed #8c8f94', borderRadius: '8px', padding: '1.25em', background: '#fff' },
				} ),
				el(
					InspectorControls,
					null,
					el(
						PanelBody,
						{ title: 'Text' },
						el( TextControl, {
							label: 'Heading',
							help: site.title ? 'Leave empty to use the site setting: ' + site.title : 'Leave empty to use the site setting (no heading).',
							value: a.title,
							onChange: function ( v ) { props.setAttributes( { title: v } ); },
						} ),
						el( TextareaControl, {
							label: 'Intro text',
							help: 'Leave empty to use the site setting.',
							value: a.intro,
							onChange: function ( v ) { props.setAttributes( { intro: v } ); },
						} ),
						el( TextControl, {
							label: 'Button text',
							help: 'Leave empty to use the site setting: ' + ( site.button || 'Find my legislators' ),
							value: a.button,
							onChange: function ( v ) { props.setAttributes( { button: v } ); },
						} )
					),
					el(
						PanelBody,
						{ title: 'Options' },
						choice( 'Collapsible', 'The heading and intro become a bar with a + that opens and closes the lookup.', 'collapsible', props ),
						on( a, 'collapsible' ) ? choice( 'Start collapsed', 'Otherwise it starts open.', 'collapsed', props ) : null,
						choice( 'Email and phone number', "Shows each legislator's official email and phone number.", 'contact', props ),
						choice( 'wyoleg.gov profile link', "Links to each legislator's page on wyoleg.gov, in a new tab.", 'profile', props ),
						on( a, 'profile' )
							? el( TextControl, {
								label: 'Profile link text',
								help: 'Leave empty to use the site setting: ' + ( site.profile_text || 'View wyoleg.gov profile' ),
								value: a.profileText,
								onChange: function ( v ) { props.setAttributes( { profileText: v } ); },
							} )
							: null,
						choice( 'Address suggestions', 'Suggests matching Wyoming addresses as visitors type.', 'suggest', props ),
						choice( '"Use my current location"', "Lets visitors use their device's location instead of typing an address.", 'locate', props ),
						el( 'p', { style: { color: '#757575' } }, 'Change the site settings under Settings → WY Find My Legislator.' )
					)
				),
				on( a, 'collapsible' )
					? el( 'p', { style: { margin: '0 0 .6em', color: '#757575', fontSize: '.85em' } },
						'Collapsible on the page: heading and intro with a +, starting ' + ( on( a, 'collapsed' ) ? 'closed.' : 'open.' ) )
					: null,
				title ? el( 'strong', { style: { fontSize: '1.2em' } }, title ) : null,
				intro ? el( 'p', { style: { margin: '.3em 0 .8em' } }, intro ) : null,
				el(
					'div',
					{ style: { display: 'flex', gap: '.5em' } },
					el( 'div', { style: { flex: 1, border: '1px solid #8c8f94', borderRadius: '6px', padding: '.6em', color: '#757575' } }, 'Your home address' ),
					el( 'div', { style: { background: accent, color: '#fff', borderRadius: '6px', padding: '.6em 1.2em', fontWeight: 700 } }, a.button || site.button || 'Find my legislators' )
				),
				( mode( a, 'locate' ) || ( site.locate ? 'on' : 'off' ) ) === 'on'
					? el( 'p', { style: { margin: '.5em 0 0', color: accent, fontWeight: 600, textDecoration: 'underline' } }, 'Use my current location' )
					: null,
				el( 'p', { style: { fontSize: '.85em', color: '#757575', margin: '.8em 0 0' } }, 'Preview: the working address lookup appears on the published page.' )
			);
		},
		save: function () {
			return null; // drawn by PHP on the live page
		},
	};
	blocks.registerBlockType( 'wy-find-my-legislator/lookup', settings );
	// Blocks saved under the earlier name, hidden from the block list.
	if ( ! blocks.getBlockType( 'find-my-legislator/lookup' ) ) {
		blocks.registerBlockType( 'find-my-legislator/lookup', Object.assign( {}, settings, { supports: { html: false, align: [ 'wide', 'full' ], spacing: { margin: true }, inserter: false } } ) );
	}
} )( window.wp.blocks, window.wp.element, window.wp.blockEditor, window.wp.components );
