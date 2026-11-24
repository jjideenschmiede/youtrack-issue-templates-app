import React from 'react';
import type {HostAPI} from '../../../@types/globals';
import {mount} from '../common/theme-root';
import {App} from './app';
import './app.css';

const updates = new EventTarget();
const host = await YTApp.register({
  onUpdateEntity: () => {
    updates.dispatchEvent(new Event('update'));
  }
}) as HostAPI;

mount(<App host={host} updates={updates}/>);
