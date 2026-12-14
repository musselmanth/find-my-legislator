=== WY Find My Legislator ===
Requires at least: 5.8
Tested up to: 6.9
Stable tag: 1.5.0
License: GPLv2 or later

Visitors type their address to see their Wyoming House and Senate legislators.

== How to use ==

In the page editor, click the + button, search for "legislator", and add the
"WY Find My Legislator" block. Publish or update the page. That's it.

You can add it to as many pages as you like. To change the heading or the
intro sentence, select the block and use the "Text" panel on the right.

Using the Classic editor, a page builder, or a widget area? Type this anywhere
text goes:

[find_my_legislator]

In a page builder (such as Beaver Builder, Elementor or Divi), paste it into the builder's Shortcode element, or its HTML
or Code element.

Site-wide settings (heading, intro, button text, collapsible layout, suggestions, "Use my current location",
link color, button style) are under Settings > WY Find My Legislator, with a
preview. Every lookup on the site uses them.

To change one placement only, add settings to its shortcode:
  title="..."        replaces the heading (title="" hides it)
  intro="..."        replaces the sentence under the heading
  button="..."       changes the search button's text
  collapsible="on"   heading and intro become a bar with a + that opens the lookup
  collapsed="off"    with collapsible="on": start open instead of closed
  contact="on"       shows each legislator's official email and phone number
  profile="off"      hides the "View wyoleg.gov profile" link
  profile-text="..." changes that link's text
  locate="on"        shows the "Use my current location" link ("off" hides it)
  suggest="off"      turns off address suggestions while typing ("on" turns them on)
  accent="#262262"   link color (and button color on pages with no other buttons)
  match-site="off"   don't copy the site's own button style

Example:
[find_my_legislator title="Who represents you?" locate="on"]

The same instructions are under "View details" on the Plugins screen.


== Where the information comes from ==

Legislator names, photos and links come from the Wyoming Legislature
(wyoleg.gov) and update automatically, including when a new legislature is
seated. District boundaries are the official US Census Bureau maps.

== Changelog ==

= 1.5.0 =
* Show legislators' official email and phone number (contact="on", off by default).
* Hide the wyoleg.gov profile link (profile="off") or change its text (profile-text="...").

= 1.4.1 =
* Instructions now cover any page builder (such as Beaver Builder, Elementor or Divi), using its Shortcode, HTML or Code element.

= 1.4.0 =
* Site-wide defaults under Settings > WY Find My Legislator, with a preview.
* Change the search button's text (button="...").
* Collapsible layout that opens with a + (collapsible="on"), starting closed or open (collapsed="off").
* Block settings can follow the site defaults or turn an option on or off for one block.

= 1.3.0 =
* Address suggestions while typing (turn off with suggest="off"), and an x to clear the address box.

= 1.2.0 =
* "View details" popup with instructions and customization options.

= 1.1.0 =
* "Use my current location" option (locate="on").
* Every shortcode setting passes through to the lookup, so new options work without a plugin update.

= 1.0.0 =
* First release: block and shortcode.
