# Componentes de terceros

- Archivo SemiCondensed Bold, Copyright 2020 The Archivo Project Authors, OFL-1.1. Original de https://github.com/Omnibus-Type/Archivo con licencia en assets/archivo/OFL.txt.
- npm (orígenes y versiones en package-lock.json). @napi-rs/canvas y sus paquetes nativos, ajv, fast-deep-equal, json-schema-traverse, require-from-string, fast-check y pure-rand usan MIT. fast-uri usa BSD-3-Clause.
- Skia, la biblioteca gráfica principal del binario `skia.win32-x64-msvc.node`, usa BSD-3-Clause. Su aviso de copyright, según el archivo LICENSE oficial en https://github.com/google/skia/blob/main/LICENSE, es «Copyright (c) 2011 Google Inc. All rights reserved.». El texto completo de la licencia BSD-3-Clause está en ese mismo enlace.
- @napi-rs/canvas 1.2.1: el paquete nativo `@napi-rs/canvas-win32-x64-msvc` 1.2.1 (el que instala Windows x64) incluye un SBOM CycloneDX 1.6 en `sbom.cdx.json`, publicado en https://unpkg.com/@napi-rs/canvas-win32-x64-msvc@1.2.1/sbom.cdx.json. Según ese SBOM:
  - El binario `skia.win32-x64-msvc.node` compila bibliotecas con licencias MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC (libloading 0.9.0), Zlib (zlib y foldhash 0.2.0), libpng-2.0 (libpng), ICU (icu), FTL (freetype, versión 264b5fbf5b912b39f98d038bf75d39be0a73f21b) y MPL-2.0 (cssparser 0.38.0, cssparser-macros 0.7.1, dtoa-short 0.3.5, selectors 0.43.0).
  - También declara combinaciones: MIT OR Apache-2.0; Zlib OR Apache-2.0 OR MIT (bytemuck 1.25.2, bytemuck_derive 1.12.1); Apache-2.0 OR MIT; Apache-2.0 / MIT (fnv 1.0.7); BSD-3-Clause AND IJG AND Zlib (libjpeg-turbo); (MIT OR Apache-2.0) AND Unicode-3.0 (unicode-ident 1.0.27); Unicode-3.0 (yoke 0.8.4, yoke-derive 0.8.4, zerofrom 0.1.8, zerofrom-derive 0.1.8); Apache-2.0 (codespan-reporting 0.13.1, highway, wuffs); Unlicense OR MIT (memchr 2.8.3, termcolor 1.4.1, winapi-util 0.1.11).
  - El SBOM no declara licencia para anstyle 1.0.14, canvas 0.1.0, clap 4.6.7, clap_builder 4.6.7, clap_lex 1.1.1, cxxbridge-cmd 1.0.205, skia-fontations 0.0.0 ni strsim 0.11.1, y no nombra a Skia.
- FFmpeg y FFprobe son programas externos de https://ffmpeg.org/. La compilación con libx264 usa GPL. No se redistribuyen.
- Los PNG de prueba son renders propios bajo Apache-2.0.

## Obligaciones de FTL

Este proyecto incluye `freetype` (fijado en el SBOM como el commit `264b5fbf5b912b39f98d038bf75d39be0a73f21b`, que corresponde a FreeType 2.14.2), distribuido bajo FTL (FreeType License). El texto completo está en https://freetype.org/license.html y en https://gitlab.freedesktop.org/freetype/freetype/-/blob/master/docs/FTL.TXT.

Porciones de este software son copyright © 2026 The FreeType Project (https://freetype.org). Todos los derechos reservados.

El aviso de FTL.TXT pide reemplazar `<year>` por el año de la versión de FreeType usada; el código fuente de la versión fijada en el SBOM declara `Copyright (C) 1996-2026 by David Turner, Robert Wilhelm, and Werner Lemberg`, por lo que el año afirmado es 2026. Términos legales 1 a 3:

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

## Obligaciones de MPL-2.0

`cssparser`, `cssparser-macros`, `dtoa-short` y `selectors` se distribuyen bajo MPL-2.0. El texto completo está en https://mozilla.org/MPL/2.0/. El código fuente de las cuatro bibliotecas, en las versiones compiladas en el binario, se obtiene de:

- `cssparser` 0.38.0: https://github.com/servo/rust-cssparser y https://docs.rs/crate/cssparser/0.38.0/source/
- `cssparser-macros` 0.7.1: https://github.com/servo/rust-cssparser y https://docs.rs/crate/cssparser-macros/0.7.1/source/
- `dtoa-short` 0.3.5: https://github.com/upsuper/dtoa-short y https://docs.rs/crate/dtoa-short/0.3.5/source/
- `selectors` 0.43.0: https://github.com/servo/stylo y https://docs.rs/crate/selectors/0.43.0/source/

Responsabilidades y aviso de la licencia:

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
