import unittest
from curate import curate

FREQ={'avoid':4.6,'charge':4.9,'receipt':3.9,'outsleep':0.5,'take':5.9,'shit':5.5}
freq=lambda word:FREQ.get(word.lower(),1.0)
TOEIC='https://example.test/tu-vung-toeic-theo-chu-de'
VERBS='https://example.test/bang-dong-tu-bat-quy-tac'

def authored(id,word,meaning,level=550,topic='Đời sống',**extra):
    return {'id':id,'word':word,'meaning':meaning,'level':level,'topic':topic,'pos':'v','ipa':'','parts':[],'sources':[],
            'example':extra.pop('example','An example.'),'translation':'Một ví dụ.','patterns':[],'collocations':[],'aliases':[id],
            'reviewStatus':'editorial',**extra}

def raw(id,word,meaning,source=TOEIC,**extra):
    return {'id':id,'word':word,'meaning':meaning,'sources':[source],**extra}

def run(authored_rows,raw_rows):
    return curate(authored_rows,raw_rows,freq=freq)

class CurateTests(unittest.TestCase):
    def test_shared_gloss_is_one_sense_and_keeps_old_ids(self):
        got=run([authored('a','avoid','tránh, tránh xa')],[raw('b','Avoid','Tránh'),raw('c','Avoid','Tránh, né tránh')])['entries']
        self.assertEqual(len(got),1)
        self.assertEqual(got[0]['meaning'],'tránh, tránh xa, né tránh')
        self.assertTrue({'b','c'}<=set(got[0]['aliases']))

    def test_different_senses_stay_apart(self):
        got=run([],[raw('a','charge','khoản phí'),raw('b','charge','Sạc điện')])['entries']
        self.assertEqual(len(got),2)

    def test_pos_label_with_two_tags_does_not_block_merge(self):
        got=run([],[raw('a','Retail','Bán lẻ; thuộc bán lẻ'),raw('b','Retail','Bán lẻ (n, adj); bán lẻ hàng hóa (v)')])['entries']
        self.assertEqual(len(got),1)

    def test_themed_pages_keep_their_words_with_page_topic_and_frequency_level(self):
        result=run([],[raw('a','outsleep','ngủ quá giờ',VERBS),raw('b','take','lấy',VERBS),raw('c','shit','x',VERBS)])
        got={e['word']:(e['topic'],e['level']) for e in result['entries']}
        self.assertEqual(got,{'outsleep':('Động từ bất quy tắc',900),'take':('Động từ bất quy tắc',350)})
        self.assertEqual([h['reason'] for h in result['held']],['blocked_word'])

    def test_word_also_on_a_toeic_page_is_not_moved_to_the_themed_topic(self):
        got=run([],[raw('a','take','lấy',VERBS),raw('b','take','lấy',TOEIC)])['entries']
        self.assertEqual(len(got),1)
        self.assertNotEqual(got[0]['topic'],'Động từ bất quy tắc')

    def test_toeic_listed_word_is_not_ranked_rare(self):
        got=run([],[raw('a','Receipt','biên lai')])['entries']
        self.assertEqual(got[0]['level'],550)

    def test_authored_level_and_topic_win(self):
        got=run([authored('a','avoid','tránh',level=350,topic='Đời sống')],[raw('b','avoid','né')])['entries']
        self.assertEqual({(e['level'],e['topic']) for e in got},{(350,'Đời sống')})

if __name__=='__main__':
    unittest.main()
