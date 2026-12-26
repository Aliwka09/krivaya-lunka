#!/bin/sh
# Собирает рисунки Gemini (art/gem/*.webp) в значки, реакции и эффекты. Нужны python3, pillow, numpy, scipy. Запуск: sh art/gem.sh
cd "$(dirname "$0")/.." && T=${1:-/tmp/gem} && rm -rf "$T" && mkdir -p "$T"
c() { python3 art/cut.py "art/gem/$1.webp" "$T/$4" "$2" "$3"; }
c s1 3x3 cup,coin,gift,two,bot,bag,gear,map,pause i
c s2 3x3 crown,flag,lock,tag,face,check,cross,copy,send i
c s3 3x3 eye,hand,ball,q,snd,mus,vib,home,again i
c s4 3x3 freeze,cube,reverse,giant,kick,ink,magnet,tomato,gust i
c s5 3x3 -,m-classic,m-race,m-chaos,m-out,m-quiz,help-friend,help-half,help-swap i
c s6 3x3 help-time,time,yes,no,lantern,sand,fog,heavy,shield i
c s7 3x3 w-meadow,w-lava,w-winter,w-beach,w-candy,w-space,w-desert,w-city,w-noor i
c s8 3x3 w-mix,mix,d-easy,d-mid,d-hard,d-all,door,two,star i
c s9 3x3 w-ocean,w-park,o-gate,o-orb,o-post,o-disc,o-hill,o-grav,o-cannon i
c s10 3x3 -,-,-,w-toys,o-tilt,o-laser,o-walk,o-jet,o-pipe i
c s11 3x3 ward,w-jungle,luck,soap,blind,ghost,mirror,help-chance,help-hint i
c s12 3x3 gold,flash,streak,free,plus,o-spring,shuf,-,- i
c e1 3x3 laugh,cool,cry,angry,clown,clap,shock,peace,lol e
c e2 3x3 fire,think,sleep,hearts,dua,wow,hurry,rage,like e
c e3 3x3 deal,boom,-,-,-,-,-,-,- e
c e3 3x3 -,-,-,tomato,ink0,ink1,hit,sand,snow f
c ui 4x2 red,yel,blue,green,cream,wood,teal,navy u
c frame 1x1 frame u
python3 art/glow.py art/gem/s11.webp "$T/i" luck=2 help-hint=8
python3 art/glow.py art/gem/s7.webp "$T/i" w-lava=1
python3 art/glow.py art/gem/s10.webp "$T/i" o-laser=5
python3 art/gem_pack.py "$T"
