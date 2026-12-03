import React from 'react';
import {
  APPLICATION_TRACK_CONFIGS,
  resolveApplicationTrack
} from '../../utils/applicationConfigs';
import { sb } from '../supabaseClient';
import { ApplicationForm } from './ApplicationForm';

export const ApplyView: React.FC = () => {
  const track =
    typeof window !== 'undefined' ? resolveApplicationTrack(window.location.search) : 'Security';
  return <ApplicationForm sb={sb} config={APPLICATION_TRACK_CONFIGS[track]} />;
};
