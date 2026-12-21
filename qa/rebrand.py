import re, io, sys

def edit(path, pairs):
    s = open(path, encoding='utf-8').read()
    for a, b in pairs:
        if a not in s:
            print('MISS', path, '|', a[:70])
            continue
        s = s.replace(a, b)
    open(path, 'w', encoding='utf-8').write(s)

edit('views/layout.ejs', [
    ('tiffins and bottles in Kanpur.', 'tiffins and bottles in Indirapuram, Ghaziabad.'),
    ('Made in Kanpur since 2016', 'Made in Indirapuram since 2026'),
])

edit('views/partials/header.ejs', [
    ('Thaila<small>Kanpur</small>', 'Thaila<small>Indirapuram</small>'),
])

edit('views/partials/footer.ejs', [
    ('made in Kanpur, Uttar Pradesh.', 'made in Indirapuram, Ghaziabad.'),
    ('+91 512 400 1188', '+91 120 400 1188'),
])

edit('views/pages/home.ejs', [
    ('Est. 2016 · Kanpur, Uttar Pradesh', 'Est. 2026 · Indirapuram, Ghaziabad'),
    ('cut and stitched in one workshop on Latouche Road.', 'cut and stitched in one workshop in Indirapuram.'),
    ('Autumn drop · Kanpur', 'Autumn drop · Indirapuram'),
    ('Latouche Road has been a leather market since the 1880s. We started there in 2016 with four sewing machines and a hand-cutter. Everything we sell is made in that building or by two units we have worked with for six years, which is why the stitching is the same on a ₹599 card holder as on a ₹3,499 satchel.',
     'Indirapuram is a quarter of small workshops and family units. We opened our room there in 2026 with four sewing machines and a hand-cutter. Everything we sell is made in that room or by two units a few streets away, which is why the stitching is the same on a ₹599 card holder as on a ₹3,499 satchel.'),
])

edit('views/pages/about.ejs', [
    ('Thaila started in 2016 in a rented room on Latouche Road, Kanpur, with four sewing machines, one hand-cutter and a stack of buffalo hide. The first order was forty school bags for a convent in Civil Lines.',
     'Thaila started in 2026 in a rented room in Indirapuram, Ghaziabad, with four sewing machines, one hand-cutter and a stack of buffalo hide. The first order was forty school bags for a convent school in Civil Lines.'),
    ('Ten years later we have sixty-two people, a proper cutting floor, and two partner units within walking distance. Everything we sell is made in that building or those two units. Nothing is imported and re-labelled.',
     'We are eight people at the machines, a proper cutting floor, and two partner units within walking distance. Everything we sell is made in that room or those two units. Nothing is imported and re-labelled.'),
    ('Most of what you see here has been in the catalogue for two or three years, with small changes when a zip fails or a strap gets complained about twice.',
     'We opened with forty-eight products, and we add to them when a design earns its place rather than every season. When a zip fails or a strap gets complained about twice, we change it in the next run.'),
    ('Cutting floor, Latouche Road. Photographed in March 2026.', 'Cutting floor, Indirapuram. Photographed in November 2026.'),
])

edit('views/pages/contact.ejs', [
    ('112/4 Latouche Road<br>Kanpur, Uttar Pradesh 208001', 'Shop 12, Niti Khand 1<br>Indirapuram, Ghaziabad, Uttar Pradesh 201014'),
    ('+91 512 400 1188', '+91 120 400 1188'),
])

edit('views/pages/faq.ejs', [
    ('Dispatch within 2 working days from Kanpur. 3–5 days to Delhi, Mumbai, Bengaluru, Hyderabad and Chennai; 5–7 days elsewhere.',
     'Dispatch within 2 working days from Indirapuram. 1–2 days across Delhi NCR, 3–5 days to Mumbai, Bengaluru, Hyderabad and Chennai, 5–7 days elsewhere.'),
    ('full-grain buffalo, vegetable-tanned in Kanpur.', 'full-grain buffalo, vegetable-tanned in Uttar Pradesh.'),
    ('One, at 112/4 Latouche Road, Kanpur 208001.', 'One, at Shop 12, Niti Khand 1, Indirapuram, Ghaziabad 201014.'),
])

edit('views/pages/page.ejs', [
    ('our workshop at 112/4 Latouche Road, Kanpur.', 'our workshop at Shop 12, Niti Khand 1, Indirapuram, Ghaziabad.'),
    ('the courts at Kanpur, Uttar Pradesh.', 'the courts at Ghaziabad, Uttar Pradesh.'),
])

edit('views/pages/product.ejs', [
    ('Dispatch within 2 working days from Kanpur. Delivery in 3–5 days to metros, 5–7 to the rest of India.',
     'Dispatch within 2 working days from Indirapuram. Delivery in 1–2 days across Delhi NCR, 3–5 days to other metros, 5–7 to the rest of India.'),
])

edit('src/app.js', [
    ("phone: '+91 512 400 1188'", "phone: '+91 120 400 1188'"),
])

edit('src/routes/store.js', [
    ('dabbas made in Kanpur', 'dabbas made in Indirapuram'),
    ('all made in our Kanpur workshop or by the two units we work with.', 'all made in our Indirapuram workshop or by the two units we work with.'),
])

edit('src/seed.js', [
    ('Made in a workshop in Kanpur that has been doing this since the eighties.', 'Made in a partner workshop in Indirapuram that has been doing this since the eighties.'),
    ("'Packed at Kanpur warehouse'", "'Packed at Indirapuram warehouse'"),
    ("'+91 512 400 1188'", "'+91 120 400 1188'"),
])
print('done')
