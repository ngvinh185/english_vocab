import unittest
from prep_catalogue import extract_page, build_catalogue, split_word


class CatalogueTests(unittest.TestCase):
    def test_rowspan_category_does_not_shift_words(self):
        page = {"url": "https://prepedu.com/vi/blog/tu-vung-part-2-toeic", "html": '''
        <h2>People</h2><table><tr><th>Phân loại</th><th>Từ vựng</th><th>Giải nghĩa</th><th>Ví dụ</th></tr>
        <tr><td rowspan="2">Office</td><td>accountant</td><td>kế toán</td><td>Do not copy this example.</td></tr>
        <tr><td>manager</td><td>quản lý</td><td>Another example.</td></tr></table>'''}
        rows, _ = extract_page(page)
        self.assertEqual([r['word'] for r in rows], ['accountant', 'manager'])
        self.assertTrue(all(r['category'] == 'Office' for r in rows))
        self.assertNotIn('example', str(rows))

    def test_combined_meaning_and_ipa_with_verb_pattern(self):
        page = {"url": "https://prepedu.com/vi/blog/test", "html": '''
        <table><tr><th>Từ vựng &amp; Ý nghĩa</th><th>Ví dụ</th></tr>
        <tr><td>sign /saɪn/: ký tên</td><td>example</td></tr>
        <tr><td>inquire (about): hỏi về</td><td>example</td></tr></table>'''}
        rows, _ = extract_page(page)
        self.assertEqual(rows[0]['word'], 'sign')
        self.assertEqual(rows[0]['ipa'], '/saɪn/')
        self.assertEqual(rows[1]['word'], 'inquire (about)')

    def test_dedup_keeps_all_sources_and_different_senses(self):
        rows = [{'word': 'Charge', 'meaning': 'tính phí', 'source': 'a', 'part': 5},
                {'word': 'charge', 'meaning': 'tính phí', 'source': 'b', 'part': 7},
                {'word': 'charge', 'meaning': 'buộc tội', 'source': 'c', 'part': 7}]
        entries = build_catalogue(rows)
        self.assertEqual(len(entries), 2)
        self.assertEqual(len(entries[0]['sources']), 2)

    def test_comparison_tables_are_not_vocabulary(self):
        page = {'url': 'https://prepedu.com/vi/blog/review', 'html': '''
        <table><tr><th>Ưu điểm</th><th>Nhược điểm</th></tr><tr><td>Free</td><td>Ads</td></tr></table>'''}
        rows, issues = extract_page(page)
        self.assertEqual(rows, [])
        self.assertEqual(issues[0]['reason'], 'not_vocabulary_table')

    def test_source_typo_and_subsection_labels(self):
        page = {'url': 'https://prepedu.com/vi/blog/test', 'html': '''
        <table><tr><th>Từ vựng</th><th>Ý ghĩa</th></tr>
        <tr><td colspan="2">Thì quá khứ</td></tr>
        <tr><td>Marketing /ˈmɑːkɪtɪŋ/ (n)</td><td>ngành tiếp thị</td></tr></table>'''}
        rows, _ = extract_page(page)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['word'], 'Marketing')
        self.assertEqual(rows[0]['meaning'], 'ngành tiếp thị')

    def test_book_description_is_not_a_header(self):
        page = {'url': 'https://prepedu.com/vi/blog/review', 'html': '''
        <table><tr><th>Ngày</th><th>Nội dung</th></tr>
        <tr><td>Thứ 2</td><td>Học từ vựng TOEIC</td></tr></table>'''}
        rows, _ = extract_page(page)
        self.assertEqual(rows, [])

    def test_phrase_labels_are_not_part_of_the_word(self):
        self.assertEqual(split_word('Abide by /əˈbaɪd baɪ/ ( Phrasal verb )'), ('Abide by', '/əˈbaɪd baɪ/', 'phrasal verb'))
        self.assertEqual(split_word('feature (n/a)'), ('feature', '', 'n/a'))

    def test_slash_alternatives_are_not_mistaken_for_ipa(self):
        self.assertEqual(split_word('usually/regularly/often'), ('usually/regularly/often', '', ''))
        self.assertEqual(split_word('cable/ ˈkeɪ bəl /'), ('cable', '/ˈkeɪ bəl/', ''))

    def test_separate_part_of_speech_column_is_preserved(self):
        page={'url':'https://study4.com/posts/sample/','html':'''<h2>Office</h2>
        <table><tr><th>Từ vựng</th><th>Phiên âm IPA</th><th>Loại từ</th><th>Nghĩa tiếng Việt</th><th>Câu ví dụ</th></tr>
        <tr><td>resolve</td><td>/rɪˈzɑːlv/</td><td>v</td><td>giải quyết</td><td>Not collected.</td></tr></table>'''}
        rows,_=extract_page(page)
        self.assertEqual(rows[0]['pos'],'v')
        self.assertEqual(rows[0]['ipa'],'/rɪˈzɑːlv/')
        self.assertNotIn('example',rows[0])

    def test_irregular_verbs_keep_forms_and_gloss(self):
        page={'url':'https://prepedu.com/vi/blog/verbs','html':'''<table>
        <tr><th>STT</th><th>Nguyên mẫu (V1)</th><th>Quá khứ (V2)</th><th>Quá khứ phân từ (V3)</th><th>Nghĩa</th></tr>
        <tr><td>1</td><td>arise</td><td>arose</td><td>arisen</td><td>phát sinh</td></tr></table>'''}
        rows,_=extract_page(page)
        self.assertEqual(rows[0]['word'],'arise')
        self.assertEqual(rows[0]['meaning'],'phát sinh')
        self.assertEqual(rows[0]['forms'],{'past':'arose','past_participle':'arisen'})

    def test_english_vietnamese_column_names(self):
        rows,_=extract_page({'url':'https://vn.elsaspeak.com/sample/','html':'<table><tr><th>Tiếng Anh</th><th>Phiên âm</th><th>Tiếng Việt</th></tr><tr><td>Hair</td><td>/heər/</td><td>Tóc</td></tr></table>'})
        self.assertEqual(rows[0]['word'],'Hair')
        self.assertEqual(rows[0]['meaning'],'Tóc')

    def test_bulleted_words_with_pronunciation_not_example_sentences(self):
        rows,_=extract_page({'url':'https://vn.elsaspeak.com/sample/','html':'''<h3>Pets</h3><ul>
        <li>Dog /dɑːɡ/: Con chó</li><li>Builder /ˈbɪldər/ (n) Thợ xây</li>
        <li>Dogs like playing outside. → Chó thích chơi ở ngoài.</li></ul>'''})
        self.assertEqual([r['word'] for r in rows],['Dog','Builder'])
        self.assertEqual(rows[1]['pos'],'n')

    def test_email_templates_are_retained_without_inventing_translations(self):
        page = {'url': 'https://prepedu.com/vi/blog/test', 'html': '''
        <table><tr><td></td><td colspan="2">Từ vựng TOEIC Writing</td></tr>
        <tr><td>Common Language</td><td>More Formal</td><td>Less Formal</td></tr>
        <tr><td>Requests</td><td><ul><li>Would you mind…?</li></ul></td><td><ul><li>Please …</li></ul></td></tr></table>'''}
        rows, issues = extract_page(page)
        self.assertEqual(rows, [])
        pending = [i for i in issues if i['reason'] == 'missing_translation']
        self.assertEqual([i['word'] for i in pending], ['Would you mind…?', 'Please …'])


if __name__ == '__main__':
    unittest.main()
