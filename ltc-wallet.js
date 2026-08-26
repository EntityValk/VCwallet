
(() => {
  "use strict";
  const NETWORKS = {
    mainnet: {api:"https://litecoinspace.org/api", storage:"vcwalletLitecoinMainnetV1", version:0x30, label:"Litecoin Mainnet"},
    testnet: {api:"https://testnetscan.com/ltc-testnet/api", storage:"vcwalletLitecoinTestnetV1", version:0x6f, label:"Litecoin Testnet"}
  };
  const VERSION = 1;
  let ACCOUNT_SCOPE = "unbound";
  const safeScope=v=>String(v||"unbound").replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,80)||"unbound";
  function setAccount(scope){ACCOUNT_SCOPE=safeScope(scope)}
  const scopedKey=(network)=>`${(NETWORKS[network]||NETWORKS.mainnet).storage}:${ACCOUNT_SCOPE}`;
  const legacyOwnerKey=(network)=>`vcwalletLitecoinLegacyOwner:${network}`;
  const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
  const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const G = {x:0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n,y:0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n};

  const enc = new TextEncoder();
  const hex = a => [...a].map(x=>x.toString(16).padStart(2,"0")).join("");
  const bytes = h => new Uint8Array(String(h).match(/.{1,2}/g)?.map(x=>parseInt(x,16))||[]);
  const concat=(...aa)=>{let n=aa.reduce((s,a)=>s+a.length,0),o=new Uint8Array(n),p=0;for(const a of aa){o.set(a,p);p+=a.length}return o};
  const u32le=n=>{const a=new Uint8Array(4),v=new DataView(a.buffer);v.setUint32(0,n>>>0,true);return a};
  const u64le=n=>{const a=new Uint8Array(8),v=new DataView(a.buffer);v.setBigUint64(0,BigInt(n),true);return a};
  const readU32le=(a,p)=>new DataView(a.buffer,a.byteOffset+p,4).getUint32(0,true);
  const readU64le=(a,p)=>new DataView(a.buffer,a.byteOffset+p,8).getBigUint64(0,true);
  const vi=n=>{n=BigInt(n);if(n<0xfdn)return Uint8Array.of(Number(n));if(n<=0xffffn)return concat(Uint8Array.of(0xfd),new Uint8Array([Number(n&255n),Number(n>>8n)]));if(n<=0xffffffffn)return concat(Uint8Array.of(0xfe),u32le(Number(n)));return concat(Uint8Array.of(0xff),u64le(n))};
  const mod=(a,m)=>{let r=a%m;return r<0n?r+m:r};
  const pow= (a,e,m=P)=>{let r=1n;a=mod(a,m);while(e){if(e&1n)r=r*a%m;a=a*a%m;e>>=1n}return r};
  const inv=(a,m)=>{a=mod(a,m);let b=m,u=1n,v=0n;while(b){const t=a/b;[a,b]=[b,a-t*b];[u,v]=[v,u-t*v]}return mod(u,m)};
  const pointAdd=(A,B)=>{
    if(!A)return B;if(!B)return A;
    if(A.x===B.x){if(mod(A.y+B.y,P)===0n)return null;const l=mod((3n*A.x*A.x)*inv(2n*A.y,P),P);const x=mod(l*l-2n*A.x,P);return {x,y:mod(l*(A.x-x)-A.y,P)}}
    const l=mod((B.y-A.y)*inv(B.x-A.x,P),P),x=mod(l*l-A.x-B.x,P);return {x,y:mod(l*(A.x-x)-A.y,P)};
  };
  const pointMul=(k,A=G)=>{k=mod(k,N);let R=null,Q=A;while(k){if(k&1n)R=pointAdd(R,Q);Q=pointAdd(Q,Q);k>>=1n}return R};
  const pubBytes=Q=>{const o=new Uint8Array(33);o[0]=Q.y&1n?3:2;let x=Q.x;for(let i=32;i>=1;i--){o[i]=Number(x&255n);x>>=8n}return o};
  const sha256=async a=>new Uint8Array(await crypto.subtle.digest("SHA-256",a));
  const dsha=async a=>sha256(await sha256(a));
  async function hmac(key,msg){const k=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",k,msg))}

  async function hash160(a){return ripemd160(await sha256(a))}
  const ALPH="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  function b58(a){let z=0;for(const x of a){if(x)break;z++}let n=0n;for(const x of a)n=n*256n+BigInt(x);let o="";while(n){let r=Number(n%58n);o=ALPH[r]+o;n/=58n}return "1".repeat(z)+(o||"") }
  function base58Decode(str){
    let n=0n;
    for(const ch of String(str)){const i=ALPH.indexOf(ch);if(i<0)throw new Error("Invalid Litecoin address.");n=n*58n+BigInt(i)}
    const raw=[];while(n){raw.unshift(Number(n&255n));n>>=8n}
    let zeros=0;for(const ch of String(str)){if(ch!=="1")break;zeros++}
    return Uint8Array.from([...new Array(zeros).fill(0),...raw]);
  }
  async function base58check(payload){const chk=(await dsha(payload)).slice(0,4);return b58(concat(payload,chk))}
  async function addressFromPriv(priv,network){
    const cfg=NETWORKS[network]||NETWORKS.mainnet;
    const Q=pointMul(priv),pub=pubBytes(Q),h=await hash160(pub);
    return base58check(concat(Uint8Array.of(cfg.version),h));
  }
  function hexToBig(h){return BigInt("0x"+h)}
  function privToBytes(k){const o=new Uint8Array(32);for(let i=31;i>=0;i--){o[i]=Number(k&255n);k>>=8n}return o}
  function randomPriv(){
    for(;;){
      const a=crypto.getRandomValues(new Uint8Array(32));
      let k=0n;for(const b of a)k=k*256n+BigInt(b);
      if(k>0n&&k<N)return k;
    }
  }

  // Vcwallet Recovery Phrase v1
  // 24 human-readable tokens encode the exact 256-bit wallet secret plus an
  // 8-bit SHA-256 checksum. This deliberately preserves existing Litecoin
  // private keys/addresses instead of silently moving funds to a new address.
  // It is Vcwallet-specific recovery encoding, not a claim of BIP39/BIP44
  // interoperability. WIF export remains available for Litecoin portability.
  // Vcwallet recovery codec v2.
  // New backups use exactly 24 separate plain words. The underlying 264-bit
  // private-key+checksum mapping is unchanged, so exporting a v2 phrase for an
  // existing wallet still restores the exact same Litecoin private key/address.
  //
  // Legacy v1 hyphenated Vcwallet phrases remain accepted for recovery.
  const RECOVERY_VERSION=2;
  const RECOVERY_WORDS=`cyber
criminal
twelve
words
that
with
from
which
were
this
they
have
said
what
there
their
when
been
them
into
more
pierre
would
prince
only
could
will
then
some
time
after
other
about
such
before
very
should
over
your
these
natasha
than
those
well
first
andrew
himself
down
face
upon
like
french
same
know
went
made
little
long
states
came
where
under
room
must
even
eyes
come
still
being
most
thought
people
life
again
another
away
general
hand
left
through
began
great
also
asked
rostov
while
just
army
looked
american
count
back
good
whole
shall
head
moscow
right
mary
part
felt
seemed
here
having
place
much
house
between
every
nothing
emperor
heard
nicholas
because
young
bone
take
disease
many
always
napoleon
never
three
skin
tissue
took
years
once
last
united
think
round
found
blood
power
might
father
kutuzov
both
usually
small
give
side
form
make
during
quite
turned
door
knew
suddenly
tell
told
whom
already
moment
love
large
holmes
chapter
treatment
officer
voice
russian
cases
days
among
called
dear
sonya
congress
seen
often
gave
battle
history
denisov
position
however
done
smile
free
soon
each
soldiers
become
brought
along
order
behind
women
course
result
night
patient
stood
joint
work
anything
cause
going
evidently
several
president
less
passed
wife
infection
matter
feeling
world
certain
chief
front
does
action
whether
white
question
movement
condition
herself
mind
possible
body
morning
horse
later
toward
death
dolokhov
followed
labor
necessary
money
almost
open
until
woman
nerve
want
replied
sent
troops
half
south
business
mother
england
commander
taking
wound
pain
number
leave
above
added
table
home
anna
find
boris
either
near
enemy
continued
fact
high
letter
four
project
public
held
talk
example
west
important
national
cried
friend
carried
entered
received
second
five
land
surface
light
cannot
next
used
glands
different
fire
itself
union
really
twenty
around
early
saying
sitting
best
petya
full
better
british
gutenberg
name
political
road
since
together
cold
speak
means
kept
arms
vessels
line
rose
vasili
wish
system
drawing
gone
rise
force
third
king
short
black
hair
clear
fellow
laws
children
remained
help
ready
regiment
forward
hundred
military
myself
north
peace
rode
answered
beyond
crowd
growth
tried
lost
news
anyone
past
point
service
tumour
across
anatole
interest
reached
strange
close
process
rather
sound
beside
happy
opinion
self
spoke
standing
coming
limb
making
trade
till
deep
affairs
aneurysm
operation
show
field
raised
thus
slavery
family
repeated
stopped
rest
perhaps
colonies
seeing
applied
true
muscles
affected
neck
occur
period
kind
able
else
foot
appeared
rapidly
german
husband
lower
abscess
terrible
york
least
lymph
returned
spread
company
local
middle
attention
features
noticed
reason
campaign
wall
merely
silent
steps
whose
effect
water
giving
laid
window
federal
person
soft
subject
dinner
size
believe
daughter
doctor
honor
strength
waiting
quickly
dark
trying
city
hard
feet
measures
view
bolkonski
doing
removed
account
brother
civil
foreign
lady
paper
enough
fine
character
town
afraid
single
coat
please
tears
knee
symptoms
cancer
france
ground
human
meet
nature
seat
syphilis
acute
covered
gangrene
society
although
artery
changes
neither
soul
strong
spirit
swelling
adjutant
fear
girl
grew
hours
tone
bring
helene
pale
dead
except
mouth
area
remember
clinical
fresh
need
village
lesions
plan
special
ulcer
attack
members
bagration
bridge
employed
finally
listened
alexander
various
drew
europe
doubt
pavlovna
primary
described
george
glad
decided
hope
john
relations
wrote
terms
virginia
fixed
probably
direction
fingers
killed
liable
lips
minutes
says
unable
governor
struck
capital
holding
sister
smoke
staff
study
beginning
blue
loss
moving
keep
declared
firm
idea
master
method
serious
running
consists
heavy
increased
indeed
sarcoma
simple
dress
further
influence
marked
prepared
alpatych
instead
lead
property
duty
industry
chair
expressed
living
manner
march
uncle
prevent
veins
popular
slowly
story
angry
lord
produced
observed
victory
bourienne
cells
east
effort
injury
months
upper
latter
poor
sight
similar
tendon
corner
eight
live
silver
broken
captain
destroyed
divided
peasants
expected
future
book
gold
jefferson
organisms
ball
danger
fall
tariff
explain
kissed
sure
uniform
easy
portion
prisoners
asking
chronic
majority
purpose
rule
arrived
clock
economic
filled
health
election
articular
distance
exclaimed
legs
lying
quiet
church
earth
mamma
post
section
spite
weeks
written
glass
bacteria
below
laughing
note
ought
suffrage
truth
bright
diagnosis
drove
easily
rushed
seized
senate
slight
sleep
advanced
farmers
guns
miss
pyogenic
river
tomorrow
royal
spent
balashev
miles
none
outside
railways
regarded
save
settled
vote
bank
citizens
main
normal
solution
borodino
equal
plain
stage
hill
involved
married
surprise
care
floor
forty
hussars
paid
value
wilson
aside
wide
cartilage
support
ends
farther
fibrous
figure
ladies
nose
object
progress
sense
wrong
majesty
ordinary
smolensk
issue
mass
sherlock
authority
discharge
external
flank
fluid
galloped
gentlemen
learned
path
walked
begun
bill
send
sign
absence
avoid
beautiful
bent
berg
fate
ranks
synovial
carolina
democracy
sake
source
whispered
break
cavity
cross
desire
escape
fight
finished
imagine
mucous
started
bound
multiple
play
practice
shot
bonaparte
degree
fifty
gazed
retreat
unless
adjacent
century
despite
guards
original
private
soil
success
today
amount
bodies
broad
elbow
essential
getting
jackson
ohio
required
rich
allow
appointed
boots
calm
roosevelt
sort
caught
entirely
firing
loose
porch
acts
amendment
gradually
gray
huge
scar
sought
estate
indicated
malignant
provided
wood
accepted
asleep
ebook
engaged
maid
offered
rays
report
shock
situation
type
unknown
wearing
bear
drive
excited
lies
lodge
nonsense
rarely
rupture
snow
apart
brilliant
including
pretty
weak
amid
cossacks
duties
forget
infantry
james
millions
peculiar
rising
sofa
twice
agitation
burning
died
hall
heat
lincoln
sharp
watson
bald
convinced
sovereign
speech
tikhon
adams
adopted
chest
favor
grand
pushed
secret
sore
visit
bleeding
concerned
cotton
dying
exposed
limited
opposite
paris
promised
serfs
cavalry
pacific
paused
pray
speranski
suite
theory
yard
arrested
bennigsen
circle
definite
flushed
hamilton
iron
liberty
ourselves
repair
touched
valley
agree
beneath
built
demand
immense
ones
respect
sorry
splendid
thick
wealth
address
anti
london
regular
seldom
spot
teeth
arranged
bursa
conflict
fever
food
island
obtained
paralysis
pity
risk
separated
tushin
vera
warm
yellow
bare
domestic
dull
genius
hurriedly
material
minister
muttered
secure
shed
spain
stay
supreme
tall
chosen
class
enormous
putting
ship
trunk
useful
worn
abandoned
addition
attitude
blow
canal
clay
devil
empire
extreme
guests
innocent
lifted
oedema
quarters
refused
stone
alive
arthritis
assume
austrian
bezukhov
blame
bowed
brown
club
cure
current
julie
nesvitski
onto
riding
rubles
shaft
skull
august
clot
edges
gauze
nurse
shook
sole
spring
square
weight
worth
copyright
deal
derived
elements
enlarged
journey
mexico
michael
sheath
suggested
yesterday
bacillus
bilibin
dreadful
garden
obvious
trust
wrist
announced
cyst
defense
details
didn
gazing
kuragin
rate
referred
wars
youth
animated
branches
femur
marshal
mentioned
relief
sacrifice
spanish
surgical
tongue
worse
admit
bell
cost
debt
gate
green
space
stern
tubercle
actual
ashamed
boston
existence
faith
false
fracture
horror
karataev
loud
nine
permanent
advice
anxious
ceased
failed
fatal
length
managed
moist
taxes
texas
wolf
armies
cloak
column
created
domain
kentucky
louisiana
mine
mixed
shape
sprang
stout
absorbed
acid
credit
curiosity
empty
fond
language
narrow
piece
prolonged
summer
tibia
wine
departure
gesture
goes
injection
inner
motion
nail
satisfied
science
torn
triumph
anger
dropped
entrance
famous
gathered
insisted
mistaken
page
physical
reform
search
striking
approval
brain
ears
shadow
swollen
uttered
vice
watched
wore
acquired
daniel
education
function
pulled
smooth
stupid
train
trouble
venous
based
candidate
clever
develop
grain
hastily
merry
music
performed
pipe
republic
resources
simon
sinus
tsar
vary
virtue
aspect
badly
bought
busy
delegates
drink
evil
fair
game
grafting
habit
hero
leaning
memory
ring
abroad
ankylosis
armed
band
capable
cast
choose
delicate
dron
exercise
imperial
merchants
pure
recognize
ride
awaiting
deformity
excuse
executive
gown
intimate
league
level
murat
nice
scattered
serum
sick
test
welfare
alarm
aunt
aware
barclay
bonds
cheerful
coachman
connected
depends
dignity
fool
fought
hollow
holy
informed
legal
ligation
peter
platform
recalled
ways
winter
alliance
frequent
henry
hippolyte
inherited
layer
lose
mood
moral
necrosis
occasion
october
pistol
pocket
radium
sixth
sugar
thumb
toes
toxins
trees
urged
vienna
ancient
assistant
corps
eager
elastic
fancy
fault
irregular
jumped
midst
mild
numerous
papa
purchase
shaking
shirt
silk
smell
traumatic
wages
agents
armchair
assembled
baker
epidermis
fashion
flew
frowning
glory
grave
hart
joyful
junction
modern
profound
pulse
scene
selected
septic
substance
task
tennessee
trembling
vicinity
violence
aide
arose
blushed
date
dispute
flight
flow
irish
noble
patches
revealed
ruin
tobacco
useless
using
vast
abdominal
beaten
bitter
border
cards
delay
donations
exactly
grief
illness
income
monroe
owing
pfuel
review
safe
wheels
autumn
bore
bottle
bullet
choice
comrades
cord
dollars
duke
embraced
hospital
incision
inquired
message
nodded
serous
stamp
tertiary
unlike
baby
bedroom
catch
couple
dancing
disappear
energy
exhausted
gained
hung
judge
monsieur
older
price
rough
scale
adhesions
clouds
daily
dense
ease
feeble
invited
june
madison
medium
owners
powder
proud
valet
vascular
ahead
arakcheev
china
claim
combined
dare
humerus
hunter
icon
invasion
iodoform
losing
madame
mounted
parents
retired
sons
stomach
vicomte
altered
apparent
cattle
cutaneous
davout
guilty
hanging
harm
jersey
joseph
knife
literary
loving
race
role
saber
sword
tetanus
thrust
trap
weather
wool
cruel
devoted
elson
facing
fascia
illinois
january
knoll
match
naval
november
pride
protect
reduced
retained
rolled
saddle
shell
shone
sobs
solid
steadily
superior
vital
warfare
anywhere
basis
borne
cervical
coast
collected
cousin
december
elder
fled
grass
hide
july
license
male
newly
pace
packed
pair
quantity
reflected
sergeant
shining
shut
spinal
tail
tension
tied
tired
vigorous
whip
zherkov
baggage
coal
determine
dust
ended
fast
february
femoral
grey
ilyin
macdonald
machine
mystery
payment
picked
prussia
rain
range
serene
sleigh
steward
thigh
title
vague
viii
weyrother
alcohol
angle
arguments
bold
calhoun
check
correct
darling
dirty
dogs
gaily
lads
lavrushka
lestrade
lupus
mckinley
navy
nodules
noise
ossifying
paying
precious
reign
rucastle
seek
shoes
song
swept
swiftly
temper
trial
trivial
wagons
wedding
wheat
acted
alike
archive
available
axilla
axis
bony
culture
damaged
debate
deed
dessalles
focus
folk
frost
lamp
mccarthy
onset
oregon
phenomena
reproach
screamed
seas
surrender
suture
universal
unnatural
wonder
abolition
acres
ankle
anteroom
attracted
awkward
bird
disorder
dozen
emotion
exchange
eyebrows
frame
gloomy
groin
gumma
hare
height
hounds
joke
mankind
nobody
preferred
research
spoon
stick
taft
taxation
timidly
trace
whigs
yield
chamber
chemical
deprived
diplomacy
enjoyed
flying
intra
leather
outcome
purulent
rejected
sank
shrugged
skeleton
slept
stained
stir
sweet
tormented
total
vanished
wild
adventure
begged
bending
board
borzois
burden
comfort
criticism
cutting
dragged
dunyasha
effusion
enacted
flat
hurt
ivanovich
margins
metal
palm
phrase
rendered
reward
salt
sang
scotch
skill
stiffness
topics
unhappy
alabama
alien
april
capsule
client
crisis
ilya
italian
lack
lock
otradnoe
palace
petition
pioneers
poured
pursued
redoubt
resist
rhode
ridden
roof
school
stock
thomas
tide
vous
witness
wrapped
christ
denounced
deserted
dominion
drunk
ermolov
esaul
flexed
goose
hence
keen
lipoma
migration
mingled
obliged
plump
priest
renewed
rubbed
saving
sclerosis
shame
sire
site
tarutino
unusual
vilna
virus
warning
wing
accused
aged
carbolic
challenge
dining
duel
flag
hydrops
inspector
nobility
orleans
sphere
submit
swaying
telyanin
typical
blisters
blocked
cuba
depth
draft
flung
hostile
iliac
iodine
lise
murder
pelvis
popliteal
proof
rear
rosy
seaboard
sell
slipped
slough
steel
tight
timokhin
uncertain
urine
vain
ventured
volume
advocates
awful
bushes
caleche
coronet
crushed
damp
douglas
drainage
dutch
enforce
fetch
furnish
gloves
gracious
groom
heels
hidden
http
judicial
kremlin
lofty
manifest
milk
minor
motor
obey
outer
rebellion
sheet
shop
toll
transport
travel
uncommon
waved
webster
abnormal
abundant
accident
aloud
arise
birth
bowing
brave
chicago
coarse
conquest
doses
giant
goal
gross
halted
infinite
kansas
loaded
luck
mason
medullary
midnight
myeloma
neighbor
picture
pillow
release
rows
sebaceous
sustained
uhlans
amused
aorta
chondroma
cook
crying
dokhturov
embedded
empress
encounter
endure
flap
funds
hampshire
harness
kaluga
lake
lane
laying
lumen
naevus
negative
negroes
pink
poisoning
pyaemia
runs
spare
stable
sunk
teach
tooth
upstairs
vols
wake
wept
adults
avenue
beast
bench
catherine
copies
copper
cunning
dried
envelope
eternal
flesh
gerasim
impaired
knocked
mavra
nephew
oath
outline
poland
pool
pounds
poverty
punish
ratified
reckoned
revolt
robert
route
samuel
secession
sees
slender
snuffbox
suspected
text
thee
upset
vexation
zone
aseptic
brief
bryan
cadet
cher
clerk
custom
deposit
drank
duration
edinburgh
embolism
endless
ensues
funny
gossip
gouty
harrison
hatred
hosmer
ilagin
joyous
jury
larynx
mozhaysk
naive
naked
punctured
reminded
rickets
roar
sale
saline
sallow
scheme
scoundrel
sobbing
theater
thoracic
vividly
weep
wisdom
zeal
absurd
adenoma
africa
aims
atlantic
awake
barrier
bees
behalf
bier
bundles
caries
coffee
crop
curly
dermoids
dilated
eating
elapsed
enable
expansion
fence
fleet
folded
grateful
guide
hiding
hoofs
hoping
impressed
jones
lining
mechanics
merit
moon
nebraska
neuroma
nowhere
panama
qualities
regret
rhetor
rico
root
roused
smart
stake
subtle
suction
tent
ties
tiptoe
vodka
weapon
wisconsin
wise
abuses
alleged
audible
blind
burke
buttock
dashed
dimly
drift
fatty
fitted
flames
gigantic
hitherto
honest
knights
lime
lungs
opium
orange
plenty
rice
rumors
spasms
spurs
stolen
stump
taste
washed
waste
wire
wolzogen
wretched
angioma
bath`.trim().split(/\s+/);
  if(RECOVERY_WORDS.length!==2048||new Set(RECOVERY_WORDS).size!==2048)throw new Error('Recovery word table is invalid');
  const RECOVERY_INDEX=new Map(RECOVERY_WORDS.map((w,i)=>[w,i]));

  // Legacy v1 table retained only so previously-written recovery phrases do
  // not become invalid after this update.
  const REC_LEFT=[
    'amber','aqua','astro','blaze','cobalt','comet','crystal','cyber',
    'delta','echo','ember','frost','galaxy','glint','halo','hyper',
    'ion','jade','lunar','matrix','neon','nova','orbit','pixel',
    'prism','pulse','quantum','raven','solar','sonic','vapor','zen'
  ];
  const REC_RIGHT=[
    'arc','ash','beam','bell','bloom','bolt','bridge','byte',
    'calm','cave','cloud','core','crest','dawn','drift','dune',
    'echo','edge','ember','field','flare','flux','forge','frost',
    'gate','glow','grid','harbor','haze','hill','horizon','ice',
    'key','lake','light','link','loop','meadow','mist','moon',
    'node','oak','path','peak','pine','pulse','ray','reef',
    'ridge','river','rock','root','sky','spark','star','stone',
    'stream','tide','trail','vale','wave','wind','wing','zone'
  ];
  const legacyRecoveryIndex=word=>{
    const w=String(word||'').trim().toLowerCase(),dash=w.indexOf('-');
    if(dash<1)throw new Error(`Unknown legacy recovery word: ${w||'empty'}`);
    const a=REC_LEFT.indexOf(w.slice(0,dash)),b=REC_RIGHT.indexOf(w.slice(dash+1));
    if(a<0||b<0)throw new Error(`Unknown legacy recovery word: ${w}`);
    return (a<<6)|b;
  };

  function normalizeRecoveryPhrase(phrase){
    return String(phrase||'')
      .toLowerCase()
      .replace(/[\n\r\t,;|]+/g,' ')
      .replace(/[()\[\]{}]+/g,' ')
      .replace(/\s+/g,' ')
      .trim();
  }

  function recoveryIndicesFromPhrase(phrase){
    const tokens=normalizeRecoveryPhrase(phrase).split(' ').filter(Boolean);

    // Current format: exactly 24 standalone words.
    if(tokens.length===24&&tokens.every(w=>RECOVERY_INDEX.has(w))){
      return tokens.map(w=>RECOVERY_INDEX.get(w));
    }

    // Legacy v1 format: 24 hyphenated tokens such as "cyber-arc".
    if(tokens.length===24&&tokens.every(w=>w.includes('-'))){
      return tokens.map(legacyRecoveryIndex);
    }

    // Also accept an old v1 phrase if someone replaced each hyphen with a
    // space, producing 48 tokens. This is migration compatibility only.
    if(tokens.length===48){
      const pairs=[];
      for(let i=0;i<48;i+=2)pairs.push(`${tokens[i]}-${tokens[i+1]}`);
      try{return pairs.map(legacyRecoveryIndex)}catch{}
    }

    if(tokens.length!==24)throw new Error('Recovery phrase must contain exactly 24 words.');
    const bad=tokens.find(w=>!RECOVERY_INDEX.has(w));
    throw new Error(`Unknown recovery word: ${bad||'unknown'}`);
  }

  async function recoveryPhraseFromPriv(priv){
    const entropy=privToBytes(priv),checksum=(await sha256(entropy))[0];
    const all=concat(entropy,Uint8Array.of(checksum));
    let n=0n;for(const b of all)n=(n<<8n)|BigInt(b);
    const words=[];
    for(let i=23;i>=0;i--){
      const index=Number((n>>BigInt(i*11))&0x7ffn);
      words.push(RECOVERY_WORDS[index]);
    }
    return words.join(' ');
  }

  async function privFromRecoveryPhrase(phrase){
    const indices=recoveryIndicesFromPhrase(phrase);
    let n=0n;
    for(const index of indices)n=(n<<11n)|BigInt(index);
    const all=new Uint8Array(33);
    for(let i=32;i>=0;i--){all[i]=Number(n&255n);n>>=8n}
    const entropy=all.slice(0,32),checksum=all[32],expected=(await sha256(entropy))[0];
    if(checksum!==expected)throw new Error('Recovery phrase checksum does not match. Check every word and its order.');
    const priv=hexToBig(hex(entropy));
    if(priv<=0n||priv>=N)throw new Error('Recovery phrase does not encode a valid wallet key.');
    return priv;
  }

  async function generateRecoveryPhrase(network='mainnet'){
    const priv=randomPriv();
    return {phrase:await recoveryPhraseFromPriv(priv),address:await addressFromPriv(priv,network),network,recoveryVersion:RECOVERY_VERSION};
  }
  async function restoreRecoveryPhrase(password,phrase,network='mainnet'){
    if(!password)throw new Error('Password is required.');
    const priv=await privFromRecoveryPhrase(phrase),key=scopedKey(network);
    await chrome.storage.local.set({[key]:await encrypt(priv,password)});
    return {address:await addressFromPriv(priv,network),network,recoveryVersion:RECOVERY_VERSION};
  }
  async function addressFromRecoveryPhrase(phrase,network='mainnet'){
    return addressFromPriv(await privFromRecoveryPhrase(phrase),network);
  }
  async function hasWallet(network='mainnet'){
    const cfg=NETWORKS[network]||NETWORKS.mainnet,key=scopedKey(network),ownerKey=legacyOwnerKey(network);
    const d=await chrome.storage.local.get([key,cfg.storage,ownerKey]);
    return !!(d[key]||(d[cfg.storage]&&(!d[ownerKey]||d[ownerKey]===ACCOUNT_SCOPE)));
  }
  async function encrypt(priv,password){
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const base=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveKey"]);
    const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:250000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
    const ct=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,privToBytes(priv)));
    return {version:VERSION,salt:hex(salt),iv:hex(iv),ciphertext:hex(ct)};
  }
  async function decrypt(rec,password){
    const base=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveKey"]);
    const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:bytes(rec.salt),iterations:250000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["decrypt"]);
    const p=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(rec.iv)},key,bytes(rec.ciphertext)));
    return hexToBig(hex(p));
  }
  async function get(password,network="mainnet"){
    const cfg=NETWORKS[network]||NETWORKS.mainnet;
    const key=scopedKey(network),ownerKey=legacyOwnerKey(network);
    const d=await chrome.storage.local.get([key,cfg.storage,ownerKey]);
    if(d[key]){
      const priv=await decrypt(d[key],password);
      return {priv,address:await addressFromPriv(priv,network),network};
    }
    // Older builds stored one global key per network. Only the account whose
    // password can decrypt that legacy key may adopt it, and only once.
    if(d[cfg.storage] && (!d[ownerKey] || d[ownerKey]===ACCOUNT_SCOPE)){
      try{
        const priv=await decrypt(d[cfg.storage],password);
        await chrome.storage.local.set({[key]:d[cfg.storage],[ownerKey]:ACCOUNT_SCOPE});
        return {priv,address:await addressFromPriv(priv,network),network,migrated:true};
      }catch{}
    }
    // Never silently generate a replacement address when extension storage is
    // missing. The recovery phrase must be used to reconstruct the same key.
    throw new Error('Wallet key is not stored on this device. Restore it with your 24-word recovery phrase.');
  }
  async function rekey(oldPassword,newPassword,network="mainnet"){
    const key=scopedKey(network),d=await chrome.storage.local.get(key);
    if(!d[key])return false;
    const priv=await decrypt(d[key],oldPassword);
    await chrome.storage.local.set({[key]:await encrypt(priv,newPassword)});
    return true;
  }
  async function rekeyAll(oldPassword,newPassword){
    for(const network of Object.keys(NETWORKS))await rekey(oldPassword,newPassword,network).catch(()=>{});
  }
  async function exportWIF(password,network="mainnet"){
    const {priv}=await get(password,network);
    const prefix=network==="testnet"?0xef:0xb0;
    return base58check(concat(Uint8Array.of(prefix),privToBytes(priv),Uint8Array.of(0x01)));
  }
  async function exportRecoveryPhrase(password,network="mainnet"){
    const {priv}=await get(password,network);
    return recoveryPhraseFromPriv(priv);
  }
  async function verifyRecoveryPhrase(password,phrase,network="mainnet"){
    try{
      const current=(await get(password,network)).priv,candidate=await privFromRecoveryPhrase(phrase);
      return current===candidate;
    }catch{return false}
  }
  async function importWIF(password,wif,network="mainnet"){
    const raw=base58Decode(String(wif||'').trim());
    if(raw.length!==38)throw new Error('Invalid Litecoin private-key backup');
    const payload=raw.slice(0,34),check=raw.slice(34),expected=(await dsha(payload)).slice(0,4);
    for(let i=0;i<4;i++)if(check[i]!==expected[i])throw new Error('Invalid Litecoin private-key checksum');
    const prefix=network==="testnet"?0xef:0xb0;
    if(payload[0]!==prefix||payload[33]!==0x01)throw new Error('Backup is for the wrong Litecoin network');
    const priv=hexToBig(hex(payload.slice(1,33)));
    if(priv<=0n||priv>=N)throw new Error('Invalid Litecoin private key');
    const key=scopedKey(network);
    await chrome.storage.local.set({[key]:await encrypt(priv,password)});
    return {address:await addressFromPriv(priv,network),network};
  }
  async function fetchJson(network,path,opts){
    const cfg=NETWORKS[network]||NETWORKS.mainnet;
    const r=await fetch(cfg.api+path,{cache:"no-store",...opts});const t=await r.text();if(!r.ok)throw new Error(`Litecoin API ${r.status}`);try{return JSON.parse(t)}catch{return t}}
  async function balanceDetails(address,network="mainnet"){
    const d=await fetchJson(network,`/address/${encodeURIComponent(address)}`);
    const confirmed=Number(d.chain_stats?.funded_txo_sum||0)-Number(d.chain_stats?.spent_txo_sum||0);
    const pending=Number(d.mempool_stats?.funded_txo_sum||0)-Number(d.mempool_stats?.spent_txo_sum||0);
    return {confirmed,pending,total:confirmed+pending};
  }
  async function balance(address,network="mainnet"){
    return (await balanceDetails(address,network)).total;
  }
  async function utxos(address,network="mainnet"){
    const list=await fetchJson(network,`/address/${encodeURIComponent(address)}/utxo`);
    if(!Array.isArray(list))throw new Error("Litecoin API returned an invalid UTXO list.");
    return list.filter(u=>{
      const txid=String(u?.txid||'');
      const vout=Number(u?.vout),value=Number(u?.value);
      return /^[0-9a-fA-F]{64}$/.test(txid)&&Number.isInteger(vout)&&vout>=0&&Number.isSafeInteger(value)&&value>0&&u?.status?.confirmed!==false;
    }).map(u=>({txid:String(u.txid),vout:Number(u.vout),value:Number(u.value),status:u.status||{}}));
  }
  function p2pkhScript(hash){return concat(Uint8Array.of(0x76,0xa9,0x14),hash,Uint8Array.of(0x88,0xac))}
  function push(a){return concat(vi(a.length),a)}
  function txSerialize(version,ins,outs,lock=0){return concat(u32le(version),vi(ins.length),...ins.map(i=>concat(i.txid,u32le(i.vout),push(i.script),u32le(i.sequence))),vi(outs.length),...outs.map(o=>concat(u64le(o.value),push(o.script))),u32le(lock))}
  function reverse(a){return Uint8Array.from(a).reverse()}
  async function ecdsa(msg,priv){
    const z=hexToBig(hex(msg));
    let V=new Uint8Array(32).fill(1),K=new Uint8Array(32);
    K=await hmac(K,concat(V,Uint8Array.of(0),privToBytes(priv),msg));V=await hmac(K,V);
    K=await hmac(K,concat(V,Uint8Array.of(1),privToBytes(priv),msg));V=await hmac(K,V);
    let k;for(;;){V=await hmac(K,V);k=hexToBig(hex(V));if(k>0n&&k<N)break;K=await hmac(K,concat(V,Uint8Array.of(0)));V=await hmac(K,V)}
    const R=pointMul(k),r=R.x%N;if(!r)throw new Error("Signature failed");const ss=mod(inv(k,N)*(z+r*priv),N),s=ss>N/2n?N-ss:ss;
    const ib=n=>{let a=privToBytes(n);let i=0;while(i<a.length-1&&a[i]===0)i++;a=a.slice(i);if(a[0]&128)a=concat(Uint8Array.of(0),a);return concat(Uint8Array.of(2,a.length),a)};
    const body=concat(ib(r),ib(s));return concat(Uint8Array.of(0x30,body.length),body);
  }
  function readDerInt(der,pos){
    if(der[pos]!==0x02)throw new Error("Invalid DER signature");
    const n=der[pos+1];if(!n||pos+2+n>der.length)throw new Error("Invalid DER signature");
    return {value:hexToBig(hex(der.slice(pos+2,pos+2+n))),next:pos+2+n};
  }
  function verifyEcdsa(msg,der,priv){
    if(der[0]!==0x30||der[1]!==der.length-2)throw new Error("Invalid DER signature");
    const a=readDerInt(der,2),b=readDerInt(der,a.next),r=a.value,s=b.value;
    if(b.next!==der.length||r<=0n||r>=N||s<=0n||s>=N)return false;
    const z=hexToBig(hex(msg)),w=inv(s,N),u1=mod(z*w,N),u2=mod(r*w,N),Q=pointMul(priv);
    const X=pointAdd(pointMul(u1),pointMul(u2,Q));
    return !!X&&mod(X.x,N)===r;
  }
  function readVarInt(a,pos){
    if(pos>=a.length)throw new Error("Malformed transaction");const n=a[pos++];
    if(n<0xfd)return {value:n,next:pos};
    if(n===0xfd){if(pos+2>a.length)throw new Error("Malformed transaction");return {value:a[pos]|(a[pos+1]<<8),next:pos+2}}
    if(n===0xfe){if(pos+4>a.length)throw new Error("Malformed transaction");return {value:readU32le(a,pos),next:pos+4}}
    throw new Error("Transaction is unexpectedly large");
  }
  function assertTxStructure(a,expectedIns,expectedOuts){
    let p=0;if(a.length<10)throw new Error("Malformed transaction");p+=4;
    let q=readVarInt(a,p);if(q.value!==expectedIns)throw new Error("Transaction input count mismatch");p=q.next;
    for(let i=0;i<q.value;i++){if(p+36>a.length)throw new Error("Malformed transaction input");p+=36;const v=readVarInt(a,p);p=v.next;if(p+v.value+4>a.length)throw new Error("Malformed transaction input script");p+=v.value+4}
    q=readVarInt(a,p);if(q.value!==expectedOuts)throw new Error("Transaction output count mismatch");p=q.next;
    for(let i=0;i<q.value;i++){if(p+8>a.length)throw new Error("Malformed transaction output");p+=8;const v=readVarInt(a,p);p=v.next;if(p+v.value>a.length)throw new Error("Malformed transaction output script");p+=v.value}
    if(p+4!==a.length)throw new Error("Malformed transaction trailing data");
  }
  async function scriptForAddress(address,network="mainnet"){
    const a=String(address).trim();
    if(a.toLowerCase().startsWith("ltc1")||a.toLowerCase().startsWith("tltc1")){
      // Decode Bech32 witness-v0 addresses so standard ltc1q/tltc1q recipients work.
      const lower=a.toLowerCase();
      if(a!==lower && a!==a.toUpperCase())throw new Error("Invalid mixed-case Litecoin SegWit address.");
      const pos=lower.lastIndexOf("1");
      if(pos<1||pos+7>lower.length)throw new Error("Invalid Litecoin SegWit address.");
      const hrp=lower.slice(0,pos), want=network==="testnet"?"tltc":"ltc";
      if(hrp!==want)throw new Error("Recipient address is for the wrong Litecoin network.");
      const chars="qpzry9x8gf2tvdw0s3jn54khce6mua7l";
      const vals=[];
      for(const ch of lower.slice(pos+1)){const v=chars.indexOf(ch);if(v<0)throw new Error("Invalid Litecoin SegWit address.");vals.push(v)}
      const polymod=vs=>{let chk=1;for(const v of vs){const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^v;for(let i=0;i<5;i++)if((top>>>i)&1)chk^=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3][i]}return chk>>>0};
      const expand=h=>[...h].map(c=>c.charCodeAt(0)>>5).concat([0],[...h].map(c=>c.charCodeAt(0)&31));
      if(polymod(expand(hrp).concat(vals))!==1)throw new Error("Invalid Litecoin SegWit checksum.");
      const data=vals.slice(0,-6),version=data.shift();
      if(version!==0)throw new Error("Only witness-v0 Litecoin recipients are supported.");
      let acc=0,bits=0,prog=[];
      for(const v of data){acc=(acc<<5)|v;bits+=5;while(bits>=8){bits-=8;prog.push((acc>>>bits)&255)}}
      if(bits>=5||((acc<<(8-bits))&255))throw new Error("Invalid Litecoin SegWit program.");
      if(prog.length!==20&&prog.length!==32)throw new Error("Unsupported Litecoin SegWit program.");
      return concat(Uint8Array.of(0x00,prog.length),Uint8Array.from(prog));
    }
    const raw=base58Decode(a);if(raw.length!==25)throw new Error("Invalid Litecoin address.");
    const payload=raw.slice(0,21),check=raw.slice(21),expected=(await dsha(payload)).slice(0,4);
    for(let i=0;i<4;i++)if(check[i]!==expected[i])throw new Error("Invalid Litecoin address checksum.");
    const expectedVersion=(NETWORKS[network]||NETWORKS.mainnet).version;
    if(payload[0]===expectedVersion)return p2pkhScript(payload.slice(1));
    const p2shVersion=network==="testnet"?0x3a:0x32;
    if(payload[0]===p2shVersion)return concat(Uint8Array.of(0xa9,0x14),payload.slice(1),Uint8Array.of(0x87));
    throw new Error("Unsupported Litecoin address type.");
  }
  async function feeRate(network="mainnet"){
    try{const d=await fetchJson(network,"/v1/fees/recommended");const n=Number(d.fastestFee);return Number.isFinite(n)&&n>0?n:1}catch{return 1}
  }
  const MIN_OUTPUT=10000n;
  const estimateFee=(inputs,outputs,rate)=>BigInt(Math.max(1000,Math.ceil((10+inputs*148+outputs*34)*rate)));
  async function maxSpendable(password,network="mainnet"){
    const {address}=await get(password,network);
    const list=(await utxos(address,network)).sort((a,b)=>b.value-a.value);
    if(!list.length)return {amount:0,fee:0,total:0,rate:0,inputs:0};
    const rate=await feeRate(network);
    let total=0n;for(const u of list)total+=BigInt(u.value);
    // MAX has one recipient output and no change output. Keep a small safety
    // margin by estimating two outputs; send() recalculates again before signing.
    const fee=estimateFee(list.length,2,rate),amount=total>fee?total-fee:0n;
    return {amount:Number(amount),fee:Number(fee),total:Number(total),rate,inputs:list.length};
  }
  async function send(password,to,amountLitoshi,network="mainnet"){
    const target=BigInt(Math.floor(Number(amountLitoshi)));
    if(target<MIN_OUTPUT)throw new Error("Amount is below Vcwallet's minimum Litecoin send amount (0.0001 LTC).");
    const {priv,address}=await get(password,network),outputsTarget=await scriptForAddress(to,network);
    const list=(await utxos(address,network)).sort((a,b)=>b.value-a.value),selected=[];let total=0n;
    if(!list.length)throw new Error("Your LTC is still waiting for 1 confirmation before it can be sent.");
    const rate=await feeRate(network);
    for(const u of list){selected.push(u);total+=BigInt(u.value);const fee=estimateFee(selected.length,2,rate);if(total>=target+fee)break}
    const fee=estimateFee(selected.length,2,rate);
    if(total<target+fee)throw new Error("Insufficient confirmed LTC balance for amount + network fee.");
    const ownHash=await hash160(pubBytes(pointMul(priv))),ownScript=p2pkhScript(ownHash),outputs=[{value:target,script:outputsTarget}],change=total-target-fee;
    // Litecoin Core's current dust policy is below this conservative threshold.
    // If change is smaller, add it to the miner fee rather than creating dust.
    if(change>=MIN_OUTPUT)outputs.push({value:change,script:ownScript});
    const txins=selected.map(u=>({txid:reverse(bytes(u.txid)),vout:u.vout,script:new Uint8Array(),sequence:0xffffffff}));
    const sigs=[],pub=pubBytes(pointMul(priv));
    for(let i=0;i<selected.length;i++){
      const one=txSerialize(2,txins.map((x,j)=>({...x,script:j===i?ownScript:new Uint8Array()})),outputs,0);
      const sighash=await dsha(concat(one,u32le(1))),der=await ecdsa(sighash,priv);
      if(!verifyEcdsa(sighash,der,priv))throw new Error("Local Litecoin signature self-check failed.");
      sigs.push(concat(push(concat(der,Uint8Array.of(1))),push(pub)));
    }
    const finalIns=selected.map((u,i)=>({txid:reverse(bytes(u.txid)),vout:u.vout,script:sigs[i],sequence:0xffffffff}));
    const rawBytes=txSerialize(2,finalIns,outputs,0);assertTxStructure(rawBytes,finalIns.length,outputs.length);
    const raw=hex(rawBytes),r=await fetch((NETWORKS[network]||NETWORKS.mainnet).api+"/tx",{method:"POST",headers:{"content-type":"text/plain"},body:raw}),t=(await r.text()).trim();
    if(!r.ok)throw new Error(t||"Litecoin broadcast failed");
    let parsed,txid='';try{parsed=JSON.parse(t)}catch{}
    if(typeof parsed==='string')txid=parsed;else if(parsed&&typeof parsed==='object')txid=parsed.txid||parsed.result||'';else txid=t.replace(/^"|"$/g,'');
    if(!/^[0-9a-fA-F]{64}$/.test(txid))throw new Error("Broadcast response did not contain a valid Litecoin transaction ID.");
    const actualFee=Number(total-outputs.reduce((n,o)=>n+BigInt(o.value),0n));
    return {txid:txid.toLowerCase(),fee:actualFee,raw};
  }
  window.VcwalletLTC={setAccount,get,balance,balanceDetails,send,maxSpendable,rekeyAll,exportWIF,importWIF,generateRecoveryPhrase,restoreRecoveryPhrase,addressFromRecoveryPhrase,exportRecoveryPhrase,verifyRecoveryPhrase,hasWallet,recoveryVersion:RECOVERY_VERSION,networks:Object.fromEntries(Object.entries(NETWORKS).map(([k,v])=>[k,{label:v.label}]))};
})();
