=== Find My Legislator ===
Requires at least: 5.8
Tested up to: 6.9
Stable tag: 1.3.0
License: GPLv2 or later

Visitors type their address to see their Wyoming House and Senate legislators.

== How to use ==

In the page editor, click the + button, search for "legislator", and add the
"Find My Legislator" block. Publish or update the page. That's it.

You can add it to as many pages as you like. To change the heading or the
intro sentence, select the block and use the "Text" panel on the right.

Using the Classic editor, a page builder, or a widget area? Type this anywhere
text goes:

[find_my_legislator]

In Beaver Builder, put the shortcode in an HTML module.

Optional settings for the shortcode:
  title="..."        replaces the heading (title="" hides it)
  intro="..."        replaces the sentence under the heading
  locate="on"        adds a "Use my current location" link (off by default)
  suggest="off"      turns off address suggestions while typing
  accent="#262262"   link color (and button color on pages with no other buttons)
  match-site="off"   don't copy the site's own button style

Example:
[find_my_legislator title="Who represents you?" locate="on"]

The same instructions are under "View details" on the Plugins screen.

== Where the information comes from ==

Legislator names, photos and links come from the Wyoming Legislature
(wyoleg.gov) and update automatically, including when a new legislature is
seated. District boundaries are the official US Census Bureau maps.
