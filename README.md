# SMILES Renderer

A Digital Garden plugin for the [Digital Garden Eleventy template](https://github.com/oleeskild/digitalgarden), including sites published with Forestry.md.

It renders the inline SMILES syntax used by the Obsidian **Chem** plugin and also supports fenced `smiles` code blocks.

## Features

- Renders inline `$smiles=...` expressions inside paragraphs, lists, and table cells.
- Renders fenced `smiles` code blocks, including multiple molecules (one per line).
- Shows the source SMILES in a collapsible disclosure below each structure.
- Uses Smiles Drawer in the visitor's browser; no build-time dependency or npm installation is required.
- Includes theme-aware styling and graceful error messages.

## Inline syntax

The default inline prefix in Obsidian Chem is `$smiles=`:

```text
The structure of benzene is $smiles=C1=CC=CC=C1 and it is aromatic.
```

The molecule expression ends at the next whitespace character. Add a space after the SMILES string before continuing the sentence.

## Fenced syntax

````markdown
```smiles
CC(=O)Oc1ccccc1C(=O)O
C1=CC=CC=C1
```
````

Each non-empty line is rendered as a separate molecule.

## Install

### From a GitHub repository

1. Publish this directory as the root of a public GitHub repository.
2. In your Digital Garden / Forestry.md plugin manager, install the plugin by pasting the repository URL.
3. Enable **SMILES Renderer** and rebuild/publish your garden.

### Manual installation

Copy this entire plugin directory into:

```text
src/plugins/smiles-renderer/
```

The `garden-plugin.json` file must be directly inside that directory.

## Requirements and limitations

- The visitor's browser must be able to load `https://unpkg.com/smiles-drawer@2.1.7/dist/smiles-drawer.min.js`.
- Inline expressions are delimited by whitespace, matching Obsidian Chem's documented default inline syntax. SMILES values containing whitespace are not supported in inline mode.
- Punctuation immediately following a SMILES string is treated as part of the SMILES value. Put a space before sentence punctuation if needed.
- The plugin does not execute Dataview or DataviewJS expressions.
- The plugin uses Smiles Drawer, not RDKit.js; some advanced structures may render differently from Obsidian Chem when that plugin is configured to use RDKit.js.

## Development

This plugin follows the Digital Garden `garden-plugin-author` skill:
- root-level `garden-plugin.json`
- client script declared through `scripts`
- stylesheet declared through `styles`
- no build hooks and no added npm dependencies

Test it in a Digital Garden checkout before publishing a release.
