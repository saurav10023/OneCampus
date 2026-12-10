// Usage: node update-classes-tab.cjs path/to/ClassesTab.jsx
const fs = require('fs');
const file = process.argv[2];
if (!file) throw new Error('Pass the path to ClassesTab.jsx');
const original = fs.readFileSync(file, 'utf8');
let s = original.replace(/\r\n/g, '\n');
if (s.includes('BitAddClasses')) throw new Error('This file is already updated.');

const swap = (find, make, label) => {
  if (!find.test(s)) throw new Error(`Could not find: ${label}. Nothing was changed.`);
  s = s.replace(find, make);
};

swap(/import \{ toneFor \} from '@\/styles\/tones';/, (m) => `${m}
import { Tabs } from '@/components/Ux';
import BitAddClasses from '@/components/BitAddClasses';`, 'imports');

swap(/const \[view, setView\] = useState\('day'\);/, (m) => `${m}
  const [tab, setTab] = useState('week');
  const [bitOpen, setBitOpen] = useState(false);`, 'state');

swap(/\{active\.length > 0 \? \(\s*<View style=\{styles\.statsGrid\}>[\s\S]*?(?=\{stats\.missing\.length > 0)/, () => `<View style={{ gap: 6 }}>
        <Tabs size="sm" value={tab} onChange={setTab}
          items={[{ key: 'week', label: 'Timetable' }, { key: 'extra', label: 'Extra' }]} />
        {active.length > 0 ? (
          <Text style={{ fontSize: 12.5, color: colors.muted }}>
            {active.length} a week, {fmtDur(stats.minutes)}, {stats.extraTotal} extra
            {spot ? \`. \${stats.current ? 'Now' : 'Next'}: \${subjOf(spot.subjectId).name}, \${spot.startTime}\` : ''}
          </Text>
        ) : null}
      </View>

      `, 'stats grid');

const sections = s.split('<View style={{ gap: 12 }}>');
if (sections.length !== 3) throw new Error('Could not find the two sections. Nothing was changed.');
const show = (key) => `<View style={{ gap: 12, display: tab === '${key}' ? 'flex' : 'none' }}>`;
s = sections[0] + show('week') + sections[1] + show('extra') + sections[2];

swap(/<View style=\{styles\.secHdr\}>[\s\S]*?(?=\{rules\.length === 0)/, () => `{!readOnly ? (
          <View style={styles.extraBtns}>
            <Button size="sm" style={{ flex: 1 }} disabled={noSubjects} onPress={() => setBitOpen(true)}>
              BIT periods
            </Button>
            <Button size="sm" variant="glass" style={{ flex: 1 }} disabled={noSubjects} onPress={() => openRule(null)}>
              Custom time
            </Button>
          </View>
        ) : null}

        `, 'weekly header');

swap(/\{noteDialog\}/, (m) => `<BitAddClasses
        open={bitOpen}
        onClose={() => setBitOpen(false)}
        setupId={setupId}
        setup={setup}
        subjects={subjects}
        rules={active}
        onDone={(n) => {
          setNotice(\`\${n} class\${n === 1 ? '' : 'es'} added.\`);
          load();
        }}
      />

      ${m}`, 'dialog');

fs.writeFileSync(`${file}.bak`, original);
fs.writeFileSync(file, s);
console.log(`Updated ${file}. Backup saved as ${file}.bak`);