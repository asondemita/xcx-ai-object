#!/usr/bin/env python3
"""Write projects/object-tracking.sb3, the sample project of the manual.

A star follows the person in the camera, and hides while nobody is found.
(There is always a person in front of the camera, so the sample can be tried
without any props.)

Usage: python3 scripts/make-sample-project.py [extension URL] [output file]
"""
import hashlib
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTENSION_ID = 'aiObject'
EXTENSION_URL = sys.argv[1] if len(sys.argv) > 1 else \
    'https://asondemita.github.io/xcx-ai-object/dist/aiObject.mjs'
OUTPUT = sys.argv[2] if len(sys.argv) > 2 else \
    os.path.join(ROOT, 'projects', 'object-tracking.sb3')

BACKDROP = ('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" '
            'viewBox="0 0 480 360"></svg>')
STAR = ('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">'
        '<path d="M40 5L50.6 28.4L76.1 31.3L57.1 48.6L62.3 73.7L40 61L17.7 73.7L22.9 48.6'
        'L3.9 31.3L29.4 28.4Z" fill="#fdd835" stroke="#f57f17" stroke-width="4" '
        'stroke-linejoin="round"/>'
        '</svg>')


def costume(name, svg, center):
    asset_id = hashlib.md5(svg.encode('utf-8')).hexdigest()
    return {
        'name': name,
        'bitmapResolution': 1,
        'dataFormat': 'svg',
        'assetId': asset_id,
        'md5ext': asset_id + '.svg',
        'rotationCenterX': center[0],
        'rotationCenterY': center[1]
    }, (asset_id + '.svg', svg)


def block(opcode, parent=None, next_=None, inputs=None, fields=None, **extra):
    data = {
        'opcode': opcode,
        'next': next_,
        'parent': parent,
        'inputs': inputs or {},
        'fields': fields or {},
        'shadow': False,
        'topLevel': False
    }
    data.update(extra)
    return data


def op(name):
    return EXTENSION_ID + '_' + name


def person_value(value, parent):
    """A 「[人] の [value]」 reporter. Both menus take no reporters, so their
    values are fields of the block."""
    return block(op('objectValue'), parent=parent,
                 fields={'OBJECT': ['person', None], 'VALUE': [value, None]})


blocks = {
    'flag': block('event_whenflagclicked', next_='start', topLevel=True, x=40, y=40),
    # The boxes around the things are shown from the start, so there is no
    # block to show them here.
    'start': block(op('startDetection'), parent='flag', next_='forever'),
    'forever': block('control_forever', parent='start',
                     inputs={'SUBSTACK': [2, 'if']}),
    'if': block('control_if_else', parent='forever', inputs={
        'CONDITION': [2, 'found'],
        'SUBSTACK': [2, 'show'],
        'SUBSTACK2': [2, 'hide']
    }),
    'found': block(op('isObjectFound'), parent='if', fields={'OBJECT': ['person', None]}),
    'show': block('looks_show', parent='if', next_='goto'),
    'goto': block('motion_gotoxy', parent='show', inputs={
        'X': [3, 'person_x', [4, '0']],
        'Y': [3, 'person_y', [4, '0']]
    }),
    'person_x': person_value('x', 'goto'),
    'person_y': person_value('y', 'goto'),
    'hide': block('looks_hide', parent='if')
}

backdrop, backdrop_file = costume('背景1', BACKDROP, (240, 180))
star, star_file = costume('星', STAR, (40, 40))

project = {
    'targets': [
        {
            'isStage': True,
            'name': 'Stage',
            'variables': {},
            'lists': {},
            'broadcasts': {},
            'blocks': {},
            'comments': {},
            'currentCostume': 0,
            'costumes': [backdrop],
            'sounds': [],
            'volume': 100,
            'layerOrder': 0,
            'tempo': 60,
            'videoTransparency': 50,
            'videoState': 'on',
            'textToSpeechLanguage': None
        },
        {
            'isStage': False,
            'name': '星',
            'variables': {},
            'lists': {},
            'broadcasts': {},
            'blocks': blocks,
            'comments': {},
            'currentCostume': 0,
            'costumes': [star],
            'sounds': [],
            'volume': 100,
            'layerOrder': 1,
            'visible': True,
            'x': 0,
            'y': 0,
            'size': 100,
            'direction': 90,
            'draggable': False,
            'rotationStyle': 'all around'
        }
    ],
    'monitors': [],
    'extensions': [EXTENSION_ID],
    'extensionURLs': [[EXTENSION_ID, EXTENSION_URL]],
    'meta': {'semver': '3.0.0', 'vm': '0.2.0', 'agent': ''}
}

os.makedirs(os.path.dirname(os.path.abspath(OUTPUT)), exist_ok=True)
with zipfile.ZipFile(OUTPUT, 'w', zipfile.ZIP_DEFLATED) as archive:
    # Fixed dates keep the file identical from run to run.
    def write(name, text):
        archive.writestr(zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0)), text)
    write('project.json', json.dumps(project, ensure_ascii=False))
    write(*backdrop_file)
    write(*star_file)
print('wrote', OUTPUT)
