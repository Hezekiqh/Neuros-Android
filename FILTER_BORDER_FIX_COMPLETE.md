# Filter Border Fix for Pixel Dreams Background

## Issue
The filter views were using `theme.cardBorder` which resulted in green borders with opacity for the Pixel Dreams background, while the HeaderBlock was using `currentBackground?.accentColor` which is white.

## Solution
Updated all filter view borders to use `currentBackground?.accentColor` instead of `theme.cardBorder` to match the HeaderBlock styling.

## Changes Made

### AttributesScreen.js - Filter Views

#### Routine View Filter:
- **Main button border:** Changed from `theme.cardBorder` to `currentBackground?.accentColor || '#00d9ff'`
- **Main button shadow:** Changed from `theme.cardShadow` to `currentBackground?.accentColor || '#00d9ff'`
- **Dropdown menu border:** Changed from `theme.cardBorder` to `currentBackground?.accentColor || '#00d9ff'`
- **Dropdown menu shadow:** Changed from `theme.cardShadow` to `currentBackground?.accentColor || '#00d9ff'`
- **Dropdown item borders:** Changed from `theme.cardBorder` to `currentBackground?.accentColor + '30'`

#### Side Missions Filters (List View, Location, Category):
- **All three filter buttons:** Changed border from `theme.cardBorder` to `currentBackground?.accentColor || '#00d9ff'`
- **All dropdown menus:** Changed border from `theme.cardBorder` to `currentBackground?.accentColor || '#00d9ff'`
- **All dropdown shadows:** Changed from `theme.cardShadow` to `currentBackground?.accentColor || '#00d9ff'`
- **All dropdown item borders:** Changed from `theme.cardBorder` to `currentBackground?.accentColor + '30'`

## Result
✅ **All filter borders now match the HeaderBlock border style**

For Pixel Dreams background:
- HeaderBlock border: **White** (`accentColor: '#ffffff'`)
- Filter view borders: **White** (`currentBackground?.accentColor`)
- Filter shadows: **White glow** 
- Consistent visual appearance across all UI elements

## Background Compatibility
This change works for all backgrounds:
- **Minimal Dark:** White borders/shadows
- **Pixel Dreams:** White borders/shadows
- **Deep Space:** Purple borders/shadows (`#9d4edd`)
- **Spacetime:** Cyan borders/shadows (`#00d9ff`)
- **Pastel Dream:** Pink borders/shadows (`#ff9ebb`)
- **Video Nebula:** Purple borders/shadows (`#9d4edd`)

All filter views now dynamically use the `accentColor` from the current background to match the HeaderBlock.
