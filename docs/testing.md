# Windows checks

Run the release binary on Windows 10 or 11 x64. These are manual checks for a tester. CI covers the unit suite, build and a WebView2 launch with three topmost windows, one click-through style and a return to the main panel.

| Check | Expected result |
| --- | --- |
| Open the sample above another app | Three pinned windows appear and the main panel hides |
| Put two pins over a button and enable click-through on the top one | The next pin receives the pointer. With both set to click-through, the underlying app gets the click |
| Drag a locked pin, then a free one | Only the unlocked pin moves |
| Toggle visibility, reorder, pin, then return | The order is preserved and the hidden pin stays hidden |
| Set all pins to click-through | The tray and registered keyboard shortcut still recover the editor |
| Copy a palette swatch and paste in a text editor | The swatch hex value appears |
| Save a project, quit and reopen it | Notes, images, order and properties match |
| Compare the included sample | Title changes are inside the marked area. The changed date is outside |
| Compare the same image twice | Zero changed pixels at tolerance zero |
| Try mismatched dimensions | The UI explains the mismatch and disables export |
| Resize on a secondary display, then disconnect it | Verify recovery on the primary display and check sizing manually |
