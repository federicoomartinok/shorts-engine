# Third-party components

- Archivo SemiCondensed Black, Copyright 2020 The Archivo Project Authors, OFL-1.1. Original from https://github.com/Omnibus-Type/Archivo with license in assets/archivo/OFL.txt.
- npm (sources and versions in package-lock.json). @napi-rs/canvas and its native packages, ajv, fast-deep-equal, json-schema-traverse, require-from-string, fast-check and pure-rand use MIT. fast-uri uses BSD-3-Clause.
- Skia, the main graphics library of the `skia.win32-x64-msvc.node` binary, uses BSD-3-Clause. Its copyright notice, according to the official LICENSE file at https://github.com/google/skia/blob/main/LICENSE, is “Copyright (c) 2011 Google Inc. All rights reserved.”. The full text of the BSD-3-Clause license is at that same link.
- @napi-rs/canvas 1.2.1: the native package `@napi-rs/canvas-win32-x64-msvc` 1.2.1 (the one that Windows x64 installs) includes a CycloneDX 1.6 SBOM in `sbom.cdx.json`, published at https://unpkg.com/@napi-rs/canvas-win32-x64-msvc@1.2.1/sbom.cdx.json. According to that SBOM:
  - The `skia.win32-x64-msvc.node` binary includes libraries under MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC (libloading 0.9.0), Zlib (zlib and foldhash 0.2.0), libpng-2.0 (libpng), ICU (icu), FTL (freetype, version 264b5fbf5b912b39f98d038bf75d39be0a73f21b) and MPL-2.0 (cssparser 0.38.0, cssparser-macros 0.7.1, dtoa-short 0.3.5, selectors 0.43.0).
  - It also declares combinations: MIT OR Apache-2.0; Zlib OR Apache-2.0 OR MIT (bytemuck 1.25.2, bytemuck_derive 1.12.1); Apache-2.0 OR MIT; Apache-2.0 / MIT (fnv 1.0.7); BSD-3-Clause AND IJG AND Zlib (libjpeg-turbo); (MIT OR Apache-2.0) AND Unicode-3.0 (unicode-ident 1.0.27); Unicode-3.0 (yoke 0.8.4, yoke-derive 0.8.4, zerofrom 0.1.8, zerofrom-derive 0.1.8); Apache-2.0 (codespan-reporting 0.13.1, highway, wuffs); Unlicense OR MIT (memchr 2.8.3, termcolor 1.4.1, winapi-util 0.1.11).
  - The SBOM does not declare a license for anstyle 1.0.14, canvas 0.1.0, clap 4.6.7, clap_builder 4.6.7, clap_lex 1.1.1, cxxbridge-cmd 1.0.205, skia-fontations 0.0.0 or strsim 0.11.1, and it does not name Skia.
- @napi-rs/canvas 1.2.1 on Linux x64: the native package `@napi-rs/canvas-linux-x64-gnu` 1.2.1 has its own SBOM at https://unpkg.com/@napi-rs/canvas-linux-x64-gnu@1.2.1/sbom.cdx.json. Apart from the name of the binary, `skia.linux-x64-gnu.node`, it declares the same components and licenses as the Windows one, so what follows about the FTL and the MPL-2.0 applies to both.
- FFmpeg and FFprobe are external programs from https://ffmpeg.org/. The build with libx264 uses GPL. They are not redistributed.
- assets/diagramas/recorrido.gif shows a video made with the engine from two NASA files. NASA content is generally not subject to copyright in the United States and is used under the [NASA media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/). NASA does not endorse this project. The original files are not redistributed.
  - `ParkerBeauty_HD1080.mp4`, an animation of Parker Solar Probe. Credit: NASA GSFC/CIL/Brian Monroe. https://svs.gsfc.nasa.gov/13003
  - `PIA22661`, "Twisting Prominences", a photo of the Sun. Credit: NASA/GSFC/Solar Dynamics Observatory. https://images.nasa.gov/details/PIA22661
- The test PNGs are our own renders under Apache-2.0.
- The word-time estimate in src/grabacion.mjs rewrites the method of ShortForge (https://github.com/federicoomartinok/shortforge, `cli/lib/cuts.mjs` and `engine/captions.mjs`), Apache-2.0.
- [test-design](https://github.com/openai/jillclimb/blob/0ebfe1cd020ea3e119eb54b6032e7ad606cece77/.agents/skills/test-design/SKILL.md), Copyright 2026 OpenAI, Apache-2.0. Modified for shorts-engine.

## FTL obligations

This project includes `freetype` (pinned in the SBOM as commit `264b5fbf5b912b39f98d038bf75d39be0a73f21b`), distributed under the FTL (FreeType License). That commit is later than the `VER-2-14-2` tag (its `freetype.h` still declares 2.14.2) and was included in 2.14.3. The full text is in the official FTL.TXT at https://gitlab.freedesktop.org/freetype/freetype/-/blob/master/docs/FTL.TXT; the page https://freetype.org/license.html does not contain the text; it links to FTL.TXT.

Portions of this software are copyright © 2026 The FreeType Project (https://freetype.org). All rights reserved.

The FTL.TXT notice asks to replace `<year>` with the year of the FreeType version used; the source code of the version pinned in the SBOM declares `Copyright (C) 1996-2026 by David Turner, Robert Wilhelm, and Werner Lemberg`, so the year stated is 2026. Legal terms 1 to 3:

> 1. No Warranty
>
> THE FREETYPE PROJECT IS PROVIDED `AS IS' WITHOUT WARRANTY OF ANY KIND, EITHER EXPRESS OR IMPLIED, INCLUDING, BUT NOT LIMITED TO, WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE. IN NO EVENT WILL ANY OF THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY DAMAGES CAUSED BY THE USE OR THE INABILITY TO USE, OF THE FREETYPE PROJECT.
>
> 2. Redistribution
>
> This license grants a worldwide, royalty-free, perpetual and irrevocable right and license to use, execute, perform, compile, display, copy, create derivative works of, distribute and sublicense the FreeType Project (in both source and object code forms) and derivative works thereof for any purpose; and to authorize others to exercise some or all of the rights granted herein, subject to the following conditions:
>
> - Redistribution of source code must retain this license file (`FTL.TXT') unaltered; any additions, deletions or changes to the original files must be clearly indicated in accompanying documentation. The copyright notices of the unaltered, original files must be preserved in all copies of source files.
> - Redistribution in binary form must provide a disclaimer that states that the software is based in part of the work of the FreeType Team, in the distribution documentation. We also encourage you to put an URL to the FreeType web page in your documentation, though this isn't mandatory.
>
> These conditions apply to any software derived from or based on the FreeType Project, not just the unmodified files. If you use our work, you must acknowledge us. However, no fee need be paid to us.
>
> 3. Advertising
>
> Neither the FreeType authors and contributors nor you shall use the name of the other for commercial, advertising, or promotional purposes without specific prior written permission.
>
> We suggest, but do not require, that you use one or more of the following phrases to refer to this software in your documentation or advertising materials: `FreeType Project', `FreeType Engine', `FreeType library', or `FreeType Distribution'.
>
> As you have not signed this license, you are not required to accept it. However, as the FreeType Project is copyrighted material, only this license, or another one contracted with the authors, grants you the right to use, distribute, and modify it. Therefore, by using, distributing, or modifying the FreeType Project, you indicate that you understand and accept all the terms of this license.

## MPL-2.0 obligations

`cssparser`, `cssparser-macros`, `dtoa-short` and `selectors` are distributed under MPL-2.0. The full text is at https://mozilla.org/MPL/2.0/. The source code of the four libraries, at the versions compiled in the binary, is available from:

- `cssparser` 0.38.0: https://github.com/servo/rust-cssparser and https://docs.rs/crate/cssparser/0.38.0/source/
- `cssparser-macros` 0.7.1: https://github.com/servo/rust-cssparser and https://docs.rs/crate/cssparser-macros/0.7.1/source/
- `dtoa-short` 0.3.5: https://github.com/upsuper/dtoa-short and https://docs.rs/crate/dtoa-short/0.3.5/source/
- `selectors` 0.43.0: https://github.com/servo/stylo and https://docs.rs/crate/selectors/0.43.0/source/

Responsibilities and license notice:

> 3. Responsibilities
>
> 3.1. Distribution of Source Form
>
> All distribution of Covered Software in Source Code Form, including any Modifications that You create or to which You contribute, must be under the terms of this License. You must inform recipients that the Source Code Form of the Covered Software is governed by the terms of this License, and how they can obtain a copy of this License. You may not attempt to alter or restrict the recipients' rights in the Source Code Form.
>
> 3.2. Distribution of Executable Form
>
> If You distribute Covered Software in Executable Form then:
>
> (a) such Covered Software must also be made available in Source Code Form, as described in Section 3.1, and You must inform recipients of the Executable Form how they can obtain a copy of such Source Code Form by reasonable means in a timely manner, at a charge no more than the cost of distribution to the recipient; and
>
> (b) You may distribute such Executable Form under the terms of this License, or sublicense it under different terms, provided that the license for the Executable Form does not attempt to limit or alter the recipients' rights in the Source Code Form under this License.
>
> 3.3. Distribution of a Larger Work
>
> You may create and distribute a Larger Work under terms of Your choice, provided that You also comply with the requirements of this License for the Covered Software. If the Larger Work is a combination of Covered Software with a work governed by one or more Secondary Licenses, and the Covered Software is not Incompatible With Secondary Licenses, this License permits You to additionally distribute such Covered Software under the terms of such Secondary License(s), so that the recipient of the Larger Work may, at their option, further distribute the Covered Software under the terms of either this License or such Secondary License(s).
>
> 3.4. Notices
>
> You may not remove or alter the substance of any license notices (including copyright notices, patent notices, disclaimers of warranty, or limitations of liability) contained within the Source Code Form of the Covered Software, except that You may alter any license notices to the extent required to remedy known factual inaccuracies.
>
> 3.5. Application of Additional Terms
>
> You may choose to offer, and to charge a fee for, warranty, support, indemnity or liability obligations to one or more recipients of Covered Software. However, You may do so only on Your own behalf, and not on behalf of any Contributor. You must make it absolutely clear that any such warranty, support, indemnity, or liability obligation is offered by You alone, and You hereby agree to indemnify every Contributor for any liability incurred by such Contributor as a result of warranty, support, indemnity or liability terms You offer. You may include additional disclaimers of warranty and limitations of liability specific to any jurisdiction.
>
> Exhibit A - Source Code Form License Notice
>
> This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/.
>
> If it is not possible or desirable to put the notice in a particular file, then You may include the notice in a location (such as a LICENSE file in a relevant directory) where a recipient would be likely to look for such a notice.
>
> You may add additional accurate notices of copyright ownership.
