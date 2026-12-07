// Editor side of the "Find My Legislator" block. Plain JavaScript, so no build step.
// In the editor it shows a preview box; the real widget appears on the published page.
( function ( blocks, element, blockEditor, components ) {
	var el = element.createElement;
	var useBlockProps = blockEditor.useBlockProps;
	var InspectorControls = blockEditor.InspectorControls;
	var PanelBody = components.PanelBody;
	var TextControl = components.TextControl;
	var TextareaControl = components.TextareaControl;
	var ToggleControl = components.ToggleControl;

	var DEFAULT_TITLE = 'Find your Wyoming legislators';
	var DEFAULT_INTRO = 'Enter your home address to see who represents you in the Wyoming House and Senate.';

	blocks.registerBlockType( 'find-my-legislator/lookup', {
		edit: function ( props ) {
			var a = props.attributes;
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
							help: 'Leave empty to use: ' + DEFAULT_TITLE,
							value: a.title,
							onChange: function ( v ) { props.setAttributes( { title: v } ); },
						} ),
						el( TextareaControl, {
							label: 'Intro text',
							help: 'Leave empty to use the standard sentence.',
							value: a.intro,
							onChange: function ( v ) { props.setAttributes( { intro: v } ); },
						} )
					),
					el(
						PanelBody,
						{ title: 'Options' },
						el( ToggleControl, {
							label: 'Show "Use my current location"',
							help: "Lets visitors look up their legislators using their device's location instead of typing an address.",
							checked: !! a.locate,
							onChange: function ( v ) { props.setAttributes( { locate: v } ); },
						} ),
						el( ToggleControl, {
							label: 'Suggest addresses while typing',
							help: 'Shows matching Wyoming addresses as visitors type.',
							checked: a.suggest !== false,
							onChange: function ( v ) { props.setAttributes( { suggest: v } ); },
						} )
					)
				),
				el( 'strong', { style: { fontSize: '1.2em' } }, a.title || DEFAULT_TITLE ),
				el( 'p', { style: { margin: '.3em 0 .8em' } }, a.intro || DEFAULT_INTRO ),
				el(
					'div',
					{ style: { display: 'flex', gap: '.5em' } },
					el( 'div', { style: { flex: 1, border: '1px solid #8c8f94', borderRadius: '6px', padding: '.6em', color: '#757575' } }, 'Your home address' ),
					el( 'div', { style: { background: '#1f4e79', color: '#fff', borderRadius: '6px', padding: '.6em 1.2em', fontWeight: 700 } }, 'Find my legislators' )
				),
				a.locate ? el( 'p', { style: { margin: '.5em 0 0', color: '#1f4e79', fontWeight: 600, textDecoration: 'underline' } }, 'Use my current location' ) : null,
				el( 'p', { style: { fontSize: '.85em', color: '#757575', margin: '.8em 0 0' } }, 'Preview: the working address lookup appears on the published page.' )
			);
		},
		save: function () {
			return null; // drawn by PHP on the live page
		},
	} );
} )( window.wp.blocks, window.wp.element, window.wp.blockEditor, window.wp.components );
