# Collection listing performance

Collection listings assemble card HTML in one join. Storefront previews reuse the first six cards, while location previews still render with location terms and the location action label.

On Intel macOS with Kujo 1.10.0, seven alternating measurements of the card stage for 10,000 synthetic storefronts had medians of 340.26 ms and 322.56 ms, a 5.2% reduction. A separate 150-item storefront build produced byte-identical output across all 320 files. Whole-build timings overlapped.

The generated-output contracts, other CI contracts, real Ability build with the locked Ability source, default output validation and all six frozen WebMCP-disabled variants passed. CI verification was completed in stages while the host was low on disk space.
